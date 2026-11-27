const mongoose = require("mongoose");
const {
  callService,
  getServiceUrl,
  readJson,
  requiredEnv,
  sendJson,
  startService,
  verifyToken
} = require("../shared");
const { isValidCheckoutSignature } = require("./signature");

const paymentSchema = new mongoose.Schema({
  bookingId: { type: String, required: true, unique: true, index: true },
  userId: { type: String, required: true, index: true },
  razorpayOrderId: { type: String, required: true, unique: true, index: true },
  razorpayPaymentId: { type: String, default: "" },
  signature: { type: String, default: "" },
  amount: { type: Number, required: true, min: 100 },
  currency: { type: String, default: "INR" },
  status: { type: String, enum: ["created", "authorized", "paid", "failed"], default: "created" }
}, { timestamps: true });

const Payment = mongoose.models.Payment || mongoose.model("Payment", paymentSchema);
const bookingUrl = getServiceUrl("BOOKING", 4103);

function getCredentials() {
  const keyId = requiredEnv("RAZORPAY_KEY_ID");
  const keySecret = requiredEnv("RAZORPAY_KEY_SECRET");
  if (!keyId.startsWith("rzp_test_")) {
    throw new Error("Only Razorpay test keys (rzp_test_...) are accepted by this service.");
  }
  return { keyId, keySecret };
}

async function razorpayRequest(route, options) {
  const { keyId, keySecret } = getCredentials();
  const response = await fetch(`https://api.razorpay.com/v1${route}`, {
    ...options,
    signal: AbortSignal.timeout(15000),
    headers: {
      Authorization: `Basic ${Buffer.from(`${keyId}:${keySecret}`).toString("base64")}`,
      ...(options && options.headers)
    }
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    console.error("[payments] Razorpay request rejected:", response.status);
    const error = new Error(payload.error && payload.error.description || "Razorpay could not process the request.");
    error.status = response.status;
    throw error;
  }
  return payload;
}

async function createOrder(request, response) {
  let body;
  try { body = await readJson(request); } catch (error) {
    return sendJson(response, 400, { error: error.message });
  }
  const { keyId } = getCredentials();
  const amount = Math.round(Number(body.total) * 100);
  if (!body.bookingId || !body.userId || !Number.isSafeInteger(amount) || amount < 100) {
    return sendJson(response, 400, { error: "Booking amount is invalid." });
  }

  const order = await razorpayRequest("/orders", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      amount,
      currency: "INR",
      receipt: body.bookingId.slice(0, 40),
      notes: { bookingId: body.bookingId }
    })
  });
  await Payment.create({
    bookingId: body.bookingId,
    userId: body.userId,
    razorpayOrderId: order.id,
    amount,
    currency: order.currency
  });
  return sendJson(response, 201, {
    payment: {
      keyId,
      orderId: order.id,
      amount: order.amount,
      currency: order.currency,
      description: `${body.listingTitle} · ${body.nights} nights`
    }
  });
}

async function verifyPayment(request, response) {
  const user = verifyToken(request, response);
  if (!user) return;
  let body;
  try { body = await readJson(request); } catch (error) {
    return sendJson(response, 400, { error: error.message });
  }
  const orderId = body.razorpay_order_id;
  const paymentId = body.razorpay_payment_id;
  const signature = body.razorpay_signature;
  const payment = await Payment.findOne({ razorpayOrderId: orderId, userId: user.sub });
  if (!payment) {
    return sendJson(response, 404, { error: "Payment order not found." });
  }
  const { keySecret } = getCredentials();
  if (!isValidCheckoutSignature(orderId, paymentId, signature, keySecret)) {
    return sendJson(response, 400, { error: "Payment signature is invalid." });
  }

  const providerPayment = await razorpayRequest(`/payments/${encodeURIComponent(paymentId)}`, { method: "GET" });
  if (providerPayment.order_id !== orderId || providerPayment.amount !== payment.amount) {
    return sendJson(response, 400, { error: "Payment details do not match this booking." });
  }
  if (providerPayment.status === "authorized") {
    await razorpayRequest(`/payments/${encodeURIComponent(paymentId)}/capture`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ amount: payment.amount, currency: payment.currency })
    });
  } else if (providerPayment.status !== "captured") {
    payment.status = providerPayment.status === "failed" ? "failed" : "authorized";
    payment.razorpayPaymentId = paymentId;
    payment.signature = signature;
    await payment.save();
    return sendJson(response, 402, { error: "Payment has not been captured. Please try again." });
  }

  payment.status = "paid";
  payment.razorpayPaymentId = paymentId;
  payment.signature = signature;
  await payment.save();
  const confirmation = await callService(
    bookingUrl,
    `/internal/bookings/${encodeURIComponent(payment.bookingId)}/confirm`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ paymentId })
    }
  );
  if (!confirmation.response.ok) {
    console.error("[payments] Captured payment could not confirm booking:", payment.bookingId);
    return sendJson(response, 502, { error: "Payment succeeded, but booking confirmation is delayed. Contact support with your payment ID." });
  }
  return sendJson(response, 200, {
    payment: { status: payment.status, bookingId: payment.bookingId, paymentId }
  });
}

async function handle(request, response, url) {
  if (request.method === "POST" && url.pathname === "/payments/orders") {
    try {
      return await createOrder(request, response);
    } catch (error) {
      console.error("[payments] Order creation failed:", error);
      return sendJson(response, error.status || 502, { error: error.message });
    }
  }
  if (request.method === "POST" && url.pathname === "/payments/verify") {
    try {
      return await verifyPayment(request, response);
    } catch (error) {
      console.error("[payments] Payment verification failed:", error);
      return sendJson(response, error.status || 502, { error: error.message });
    }
  }
  return sendJson(response, 404, { error: "Payment route not found." });
}

startService("payments", handle, { port: 4104 });
