const mongoose = require("mongoose");
const {
  callService,
  getServiceUrl,
  readJson,
  sendJson,
  startService,
  verifyToken
} = require("../shared");

const bookingSchema = new mongoose.Schema({
  bookingId: { type: String, required: true, unique: true, index: true },
  userId: { type: String, required: true, index: true },
  listingId: { type: String, required: true, index: true },
  listingTitle: { type: String, required: true },
  checkIn: { type: Date, required: true },
  checkOut: { type: Date, required: true },
  guests: { type: Number, required: true },
  nights: { type: Number, required: true },
  total: { type: Number, required: true },
  status: { type: String, enum: ["pending_payment", "confirmed", "cancelled"], default: "pending_payment" }
}, { timestamps: true });

const Booking = mongoose.models.Booking || mongoose.model("Booking", bookingSchema);
const listingUrl = getServiceUrl("LISTING", 4102);
const paymentUrl = getServiceUrl("PAYMENT", 4104);

function parseDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value ? null : date;
}

async function handle(request, response, url) {
  if (request.method === "GET" && url.pathname === "/bookings") {
    const user = verifyToken(request, response);
    if (!user) return;
    const bookings = await Booking.find({ userId: user.sub }).sort({ createdAt: -1 }).lean();
    return sendJson(response, 200, { bookings });
  }

  if (request.method === "POST" && url.pathname === "/bookings") {
    const user = verifyToken(request, response);
    if (!user) return;
    let body;
    try { body = await readJson(request); } catch (error) {
      return sendJson(response, 400, { error: error.message });
    }

    const checkIn = parseDate(body.checkIn);
    const checkOut = parseDate(body.checkOut);
    const guests = Number(body.guests);
    const today = new Date();
    today.setUTCHours(0, 0, 0, 0);
    if (!body.listingId || !checkIn || !checkOut || checkIn < today || checkOut <= checkIn) {
      return sendJson(response, 400, { error: "Choose a stay and valid check-in and check-out dates." });
    }
    if ((checkOut - checkIn) / 86_400_000 > 60) {
      return sendJson(response, 400, { error: "Bookings can be up to 60 nights." });
    }

    const listingResult = await callService(
      listingUrl,
      `/internal/listings/${encodeURIComponent(body.listingId)}`
    );
    if (!listingResult.response.ok) {
      return sendJson(response, listingResult.response.status, listingResult.payload);
    }
    const listing = listingResult.payload.listing;
    if (!Number.isInteger(guests) || guests < 1 || guests > listing.guests) {
      return sendJson(response, 400, { error: `This stay accommodates up to ${listing.guests} guests.` });
    }

    const pendingCutoff = new Date(Date.now() - 15 * 60 * 1000);
    const existing = await Booking.exists({
      listingId: listing.listingId,
      $or: [
        { status: "confirmed" },
        { status: "pending_payment", createdAt: { $gte: pendingCutoff } }
      ],
      checkIn: { $lt: checkOut },
      checkOut: { $gt: checkIn }
    });
    if (existing) {
      return sendJson(response, 409, { error: "Those dates are no longer available. Please choose different dates." });
    }

    const nights = Math.round((checkOut - checkIn) / 86_400_000);
    const bookingId = `BK-${new mongoose.Types.ObjectId().toString().toUpperCase()}`;
    const booking = await Booking.create({
      bookingId,
      userId: user.sub,
      listingId: listing.listingId,
      listingTitle: listing.title,
      checkIn,
      checkOut,
      guests,
      nights,
      total: nights * listing.price
    });

    let paymentResult;
    try {
      paymentResult = await callService(paymentUrl, "/payments/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bookingId,
          userId: user.sub,
          listingTitle: listing.title,
          nights,
          total: booking.total
        })
      });
    } catch (error) {
      await Booking.deleteOne({ _id: booking._id });
      console.error("[bookings] Payment service unavailable:", error);
      return sendJson(response, 502, { error: "Payment service is unavailable. Please try again." });
    }
    if (!paymentResult.response.ok) {
      await Booking.deleteOne({ _id: booking._id });
      return sendJson(response, paymentResult.response.status, paymentResult.payload);
    }
    return sendJson(response, 201, { booking, payment: paymentResult.payload.payment });
  }

  const confirmMatch = url.pathname.match(/^\/internal\/bookings\/([A-Z0-9-]+)\/confirm$/);
  if (request.method === "POST" && confirmMatch) {
    const booking = await Booking.findOneAndUpdate(
      { bookingId: confirmMatch[1], status: "pending_payment" },
      { $set: { status: "confirmed" } },
      { new: true }
    );
    if (!booking) {
      const alreadyConfirmed = await Booking.exists({ bookingId: confirmMatch[1], status: "confirmed" });
      return alreadyConfirmed
        ? sendJson(response, 200, { status: "confirmed" })
        : sendJson(response, 404, { error: "Pending booking not found." });
    }
    return sendJson(response, 200, { status: booking.status });
  }

  return sendJson(response, 404, { error: "Booking route not found." });
}

startService("bookings", handle, { port: 4103 });
