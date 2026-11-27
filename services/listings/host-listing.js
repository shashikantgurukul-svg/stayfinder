function toHostListing(application) {
  const { property } = application;
  return {
    listingId: `host-${application._id.toString()}`,
    title: property.title,
    location: `${property.city}, ${property.country}`,
    country: property.country,
    category: property.category,
    price: property.nightlyPrice,
    rating: 0,
    reviews: 0,
    guests: property.guests,
    beds: property.beds,
    baths: property.baths,
    imageUrl: property.imageUrl || "",
    badge: "New",
    description: property.description,
    amenities: property.amenities
  };
}

module.exports = { toHostListing };
