const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const test = require("node:test");
const { isValidCheckoutSignature } = require("./signature");

test("accepts a correctly signed Razorpay checkout payment", () => {
  const secret = "test_secret";
  const signature = crypto.createHmac("sha256", secret).update("order_1|pay_1").digest("hex");
  assert.equal(isValidCheckoutSignature("order_1", "pay_1", signature, secret), true);
});

test("rejects altered, malformed, and missing checkout signatures", () => {
  assert.equal(isValidCheckoutSignature("order_1", "pay_1", "00", "test_secret"), false);
  assert.equal(isValidCheckoutSignature("order_1", "pay_1", `${"a".repeat(64)}zz`, "test_secret"), false);
  assert.equal(isValidCheckoutSignature("order_1", "pay_2", "not-a-signature", "test_secret"), false);
  assert.equal(isValidCheckoutSignature("", "pay_1", "signature", "test_secret"), false);
});
