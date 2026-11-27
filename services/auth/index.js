const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");
const { readJson, requiredEnv, sendJson, startService, verifyToken } = require("../shared");

const userSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 80 },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  passwordHash: { type: String, required: true, select: false },
  favorites: { type: [String], default: [] }
}, { timestamps: true });

const User = mongoose.models.User || mongoose.model("User", userSchema);

function issueToken(user) {
  return jwt.sign(
    { sub: user._id.toString(), email: user.email, name: user.name },
    process.env.JWT_SECRET,
    { expiresIn: "2h", issuer: "stayfinder-auth" }
  );
}

async function handle(request, response, url) {
  if (request.method === "POST" && url.pathname === "/auth/register") {
    let body;
    try { body = await readJson(request); } catch (error) {
      return sendJson(response, 400, { error: error.message });
    }
    const name = typeof body.name === "string" ? body.name.trim() : "";
    const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const password = typeof body.password === "string" ? body.password : "";
    if (!name || name.length > 80 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
        password.length < 10 || Buffer.byteLength(password, "utf8") > 72) {
      return sendJson(response, 400, { error: "Enter a name, valid email, and password between 10 and 72 characters." });
    }
    if (await User.exists({ email })) {
      return sendJson(response, 409, { error: "An account with this email already exists." });
    }
    let user;
    try {
      user = await User.create({ name, email, passwordHash: await bcrypt.hash(password, 12) });
    } catch (error) {
      if (error.code === 11000) {
        return sendJson(response, 409, { error: "An account with this email already exists." });
      }
      throw error;
    }
    return sendJson(response, 201, {
      token: issueToken(user),
      user: { id: user._id, name: user.name, email: user.email }
    });
  }

  if (request.method === "POST" && url.pathname === "/auth/login") {
    let body;
    try { body = await readJson(request); } catch (error) {
      return sendJson(response, 400, { error: error.message });
    }
    const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const password = typeof body.password === "string" && Buffer.byteLength(body.password, "utf8") <= 72
      ? body.password
      : "";
    const user = await User.findOne({ email }).select("+passwordHash");
    if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
      return sendJson(response, 401, { error: "Email or password is incorrect." });
    }
    return sendJson(response, 200, {
      token: issueToken(user),
      user: { id: user._id, name: user.name, email: user.email }
    });
  }

  if (request.method === "GET" && url.pathname === "/auth/me") {
    const claims = verifyToken(request, response);
    if (!claims) return;
    const user = await User.findById(claims.sub).select("name email");
    return user
      ? sendJson(response, 200, { user: { id: user._id, name: user.name, email: user.email } })
      : sendJson(response, 401, { error: "Account no longer exists." });
  }

  if (request.method === "GET" && url.pathname === "/auth/favorites") {
    const claims = verifyToken(request, response);
    if (!claims) return;
    const user = await User.findById(claims.sub).select("favorites");
    return user
      ? sendJson(response, 200, { favorites: user.favorites })
      : sendJson(response, 401, { error: "Account no longer exists." });
  }

  if (request.method === "PUT" && url.pathname === "/auth/favorites") {
    const claims = verifyToken(request, response);
    if (!claims) return;
    let body;
    try { body = await readJson(request); } catch (error) {
      return sendJson(response, 400, { error: error.message });
    }
    if (!Array.isArray(body.favorites) || body.favorites.length > 100 ||
        body.favorites.some((id) => typeof id !== "string" || !/^[a-z0-9-]{1,80}$/.test(id))) {
      return sendJson(response, 400, { error: "Favorites must be a list of valid listing IDs." });
    }
    const user = await User.findByIdAndUpdate(
      claims.sub,
      { $set: { favorites: [...new Set(body.favorites)] } },
      { new: true, runValidators: true, select: "favorites" }
    );
    return user
      ? sendJson(response, 200, { favorites: user.favorites })
      : sendJson(response, 401, { error: "Account no longer exists." });
  }

  return sendJson(response, 404, { error: "Auth route not found." });
}

startService("auth", handle, {
  port: 4101,
  onReady: () => requiredEnv("JWT_SECRET")
});
