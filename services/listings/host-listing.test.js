const assert = require("node:assert/strict");
const test = require("node:test");
const { toHostListing } = require("./host-listing");

test("maps a host application into a public listing with a stable ID", () => {
  const listing = toHostListing({
    _id: "507f1f77bcf86cd799439011",
    property: {
      title: "Quiet Garden Cabin",
      city: "Portland",
      country: "United States",
      category: "Cabins",
      nightlyPrice: 12500,
      guests: 4,
      beds: 2,
      baths: 1,
      imageUrl: "https://example.com/cabin.jpg",
      description: "A peaceful garden cabin close to town with a fully equipped kitchen.",
      amenities: ["Garden", "Kitchen"]
    }
  });

  assert.deepEqual(listing, {
    listingId: "host-507f1f77bcf86cd799439011",
    title: "Quiet Garden Cabin",
    location: "Portland, United States",
    country: "United States",
    category: "Cabins",
    price: 12500,
    rating: 0,
    reviews: 0,
    guests: 4,
    beds: 2,
    baths: 1,
    imageUrl: "https://example.com/cabin.jpg",
    badge: "New",
    description: "A peaceful garden cabin close to town with a fully equipped kitchen.",
    amenities: ["Garden", "Kitchen"]
  });
});

test("allows a host listing without an optional image", () => {
  const listing = toHostListing({
    _id: "507f1f77bcf86cd799439011",
    property: { imageUrl: "" }
  });

  assert.equal(listing.imageUrl, "");
});
