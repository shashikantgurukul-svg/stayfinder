const crypto = require("node:crypto");

function isValidCheckoutSignature(orderId, paymentId, signature, secret) {
  if (![orderId, paymentId, secret].every((value) => typeof value === "string" && value.length > 0) ||
      typeof signature !== "string" || !/^[a-f0-9]{64}$/i.test(signature)) {
    return false;
  }
  const expected = crypto
    .createHmac("sha256", secret)
    .update(`${orderId}|${paymentId}`)
    .digest();
  let received;
  try {
    received = Buffer.from(signature, "hex");
  } catch {
    return false;
  }
  return received.length === expected.length && crypto.timingSafeEqual(received, expected);
}

module.exports = { isValidCheckoutSignature };
