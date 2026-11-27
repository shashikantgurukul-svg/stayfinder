const categories = ["Cabins", "Beachfront", "Mountains", "Amazing pools", "Desert", "Lakefront", "Design"];

function trimmed(value) {
  return typeof value === "string" ? value.trim() : "";
}

function validateHostApplication(body) {
  const host = body && body.host;
  const property = body && body.property;
  if (!host || typeof host !== "object" || Array.isArray(host) ||
      !property || typeof property !== "object" || Array.isArray(property)) {
    return { valid: false, error: "Enter your contact details and property information." };
  }
  if (typeof property.amenities !== "string") {
    return { valid: false, error: "Amenities must be provided as a comma-separated list." };
  }

  const hostName = trimmed(host.name);
  const email = trimmed(host.email).toLowerCase();
  const phone = trimmed(host.phone);
  const title = trimmed(property.title);
  const address = trimmed(property.address);
  const city = trimmed(property.city);
  const country = trimmed(property.country);
  const category = trimmed(property.category);
  const description = trimmed(property.description);
  const imageUrl = trimmed(property.imageUrl);
  const nightlyPrice = Number(property.nightlyPrice);
  const guests = Number(property.guests);
  const beds = Number(property.beds);
  const baths = Number(property.baths);
  const amenities = property.amenities.split(",").map((amenity) => amenity.trim()).filter(Boolean);

  if (!hostName || hostName.length > 80 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254 ||
      !/^\+?[\d\s().-]{7,24}$/.test(phone)) {
    return { valid: false, error: "Enter a valid host name, email address, and phone number." };
  }
  if (!title || title.length > 100 || !address || address.length > 200 ||
      !city || city.length > 100 || !country || country.length > 100 ||
      !categories.includes(category)) {
    return { valid: false, error: "Enter a valid property name, address, location, and category." };
  }
  if (!Number.isInteger(nightlyPrice) || nightlyPrice < 500 || nightlyPrice > 1000000 ||
      !Number.isInteger(guests) || guests < 1 || guests > 16 ||
      !Number.isInteger(beds) || beds < 1 || beds > 30 ||
      !Number.isInteger(baths) || baths < 1 || baths > 30) {
    return { valid: false, error: "Check the nightly price, guest capacity, beds, and bathrooms." };
  }
  if (description.length < 30 || description.length > 2000 ||
      amenities.length > 10 || amenities.some((amenity) => amenity.length > 40)) {
    return { valid: false, error: "Add a property description and no more than 10 short amenities." };
  }
  if (imageUrl) {
    try {
      const parsedImageUrl = new URL(imageUrl);
      if (!["http:", "https:"].includes(parsedImageUrl.protocol) || imageUrl.length > 500) {
        throw new Error("Invalid image URL.");
      }
    } catch {
      return { valid: false, error: "The property image must be a valid HTTP or HTTPS URL." };
    }
  }

  return {
    valid: true,
    value: {
      host: { name: hostName, email, phone },
      property: {
        title,
        address,
        city,
        country,
        category,
        nightlyPrice,
        guests,
        beds,
        baths,
        imageUrl,
        description,
        amenities
      }
    }
  };
}

module.exports = { validateHostApplication };
