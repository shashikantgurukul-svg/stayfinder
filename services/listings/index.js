const mongoose = require("mongoose");
const catalog = require("./catalog");
const { validateHostApplication } = require("./host-application-validation");
const { toHostListing } = require("./host-listing");
const { readJson, sendJson, startService } = require("../shared");

const listingSchema = new mongoose.Schema({
  listingId: { type: String, required: true, unique: true, index: true },
  title: { type: String, required: true },
  location: { type: String, required: true },
  country: { type: String, required: true },
  category: { type: String, required: true },
  price: { type: Number, required: true, min: 1 },
  rating: { type: Number, required: true },
  reviews: { type: Number, required: true },
  guests: { type: Number, required: true },
  beds: { type: Number, required: true },
  baths: { type: Number, required: true },
  imageUrl: { type: String, default: "" },
  badge: { type: String, default: "" },
  description: { type: String, required: true },
  amenities: { type: [String], default: [] }
}, { timestamps: true });

const Listing = mongoose.models.Listing || mongoose.model("Listing", listingSchema);
const hostApplicationSchema = new mongoose.Schema({
  host: {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    email: { type: String, required: true, trim: true, lowercase: true, maxlength: 254 },
    phone: { type: String, required: true, trim: true, maxlength: 24 }
  },
  property: {
    title: { type: String, required: true, trim: true, maxlength: 100 },
    address: { type: String, required: true, trim: true, maxlength: 200 },
    city: { type: String, required: true, trim: true, maxlength: 100 },
    country: { type: String, required: true, trim: true, maxlength: 100 },
    category: { type: String, required: true, enum: ["Cabins", "Beachfront", "Mountains", "Amazing pools", "Desert", "Lakefront", "Design"] },
    nightlyPrice: { type: Number, required: true, min: 500, max: 1000000 },
    guests: { type: Number, required: true, min: 1, max: 16 },
    beds: { type: Number, required: true, min: 1, max: 30 },
    baths: { type: Number, required: true, min: 1, max: 30 },
    imageUrl: { type: String, default: "", maxlength: 500 },
    description: { type: String, required: true, trim: true, minlength: 30, maxlength: 2000 },
    amenities: { type: [String], default: [] }
  },
  listingId: { type: String, default: "" },
  status: { type: String, enum: ["pending", "published"], default: "pending", index: true }
}, { timestamps: true });

const HostApplication = mongoose.models.HostApplication ||
  mongoose.model("HostApplication", hostApplicationSchema);

async function seedCatalog() {
  await Listing.bulkWrite(catalog.map((listing) => ({
    updateOne: {
      filter: { listingId: listing.listingId },
      update: { $setOnInsert: listing },
      upsert: true
    }
  })));
}

async function publishHostApplication(application) {
  const listing = toHostListing(application);
  await Listing.updateOne(
    { listingId: listing.listingId },
    { $setOnInsert: listing },
    { upsert: true }
  );
  application.listingId = listing.listingId;
  application.status = "published";
  await application.save();
}

async function publishPendingHostApplications() {
  const applications = await HostApplication.find({ status: "pending" });
  for (const application of applications) {
    await publishHostApplication(application);
  }
}

function makeFilter(searchParams) {
  const filter = {};
  const query = (searchParams.get("q") || "").trim();
  const category = searchParams.get("category");
  const guestsParam = Number(searchParams.get("guests"));
  const minPriceParam = Number(searchParams.get("minPrice"));
  const guests = Number.isFinite(guestsParam) && guestsParam > 0 ? Math.floor(guestsParam) : 1;
  const minPrice = Number.isFinite(minPriceParam) && minPriceParam >= 0 ? minPriceParam : 0;
  const rawMax = searchParams.get("maxPrice");
  const maxPriceParam = rawMax === null || rawMax === "" ? Infinity : Number(rawMax);
  const maxPrice = Number.isFinite(maxPriceParam) && maxPriceParam >= 0 ? maxPriceParam : Infinity;
  if (query) {
    const escaped = query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    filter.$or = [
      { title: { $regex: escaped, $options: "i" } },
      { location: { $regex: escaped, $options: "i" } },
      { country: { $regex: escaped, $options: "i" } }
    ];
  }
  if (category && category !== "All") filter.category = category;
  filter.guests = { $gte: guests };
  filter.price = { $gte: minPrice, ...(Number.isFinite(maxPrice) ? { $lte: maxPrice } : {}) };
  return filter;
}

async function handle(request, response, url) {
  if (request.method === "POST" && url.pathname === "/host-applications") {
    let body;
    try { body = await readJson(request); } catch (error) {
      return sendJson(response, 400, { error: error.message });
    }
    const result = validateHostApplication(body);
    if (!result.valid) {
      return sendJson(response, 400, { error: result.error });
    }
    const application = await HostApplication.create(result.value);
    await publishHostApplication(application);
    return sendJson(response, 201, {
      application: {
        id: application._id,
        status: application.status,
        listingId: application.listingId,
        submittedAt: application.createdAt
      }
    });
  }

  if (request.method === "GET" && url.pathname === "/listings") {
    const results = await Listing.find(makeFilter(url.searchParams)).sort({ rating: -1 }).lean();
    return sendJson(response, 200, { listings: results });
  }
  const publicListing = url.pathname.match(/^\/listings\/([a-z0-9-]+)$/);
  const internalListing = url.pathname.match(/^\/internal\/listings\/([a-z0-9-]+)$/);
  if (request.method === "GET" && (publicListing || internalListing)) {
    const id = (publicListing || internalListing)[1];
    const listing = await Listing.findOne({ listingId: id }).lean();
    return listing
      ? sendJson(response, 200, { listing })
      : sendJson(response, 404, { error: "Stay not found." });
  }
  return sendJson(response, 404, { error: "Listing route not found." });
}

startService("listings", handle, {
  port: 4102,
  onReady: async () => {
    await seedCatalog();
    await publishPendingHostApplications();
  }
});
