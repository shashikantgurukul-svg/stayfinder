const assert = require("node:assert/strict");
const test = require("node:test");
const { validateHostApplication } = require("./host-application-validation");

const validApplication = {
  host: { name: "Jamie Host", email: "JAMIE@example.com", phone: "+1 (555) 123-4567" },
  property: {
    title: "Quiet Garden Cabin",
    address: "10 Garden Lane",
    city: "Portland",
    country: "United States",
    category: "Cabins",
    nightlyPrice: "12500",
    guests: "4",
    beds: "2",
    baths: "1",
    imageUrl: "https://example.com/cabin.jpg",
    description: "A peaceful garden cabin close to town with a fully equipped kitchen.",
    amenities: "Garden, Kitchen, Fast Wi-Fi"
  }
};

test("normalizes valid public host applications for storage", () => {
  const result = validateHostApplication(validApplication);
  assert.equal(result.valid, true);
  assert.equal(result.value.host.email, "jamie@example.com");
  assert.equal(result.value.property.nightlyPrice, 12500);
  assert.deepEqual(result.value.property.amenities, ["Garden", "Kitchen", "Fast Wi-Fi"]);
});

test("rejects malformed host contact, unsupported category, and unsafe image URLs", () => {
  assert.equal(validateHostApplication({ ...validApplication, host: { ...validApplication.host, email: "bad" } }).valid, false);
  assert.equal(validateHostApplication({ ...validApplication, property: { ...validApplication.property, category: "Other" } }).valid, false);
  assert.equal(validateHostApplication({ ...validApplication, property: { ...validApplication.property, imageUrl: "javascript:alert(1)" } }).valid, false);
});
