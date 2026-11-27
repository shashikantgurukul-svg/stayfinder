const http = require("node:http");
const mongoose = require("mongoose");
const jwt = require("jsonwebtoken");

function requiredEnv(name) {
  const value = process.env[name];
  if (!value) throw new Error(`${name} must be set.`);
  return value;
}

async function connectDatabase() {
  await mongoose.connect(requiredEnv("MONGODB_URI"), {
    serverSelectionTimeoutMS: 10000
  });
  console.log(`MongoDB connected (${mongoose.connection.name}).`);
}

function sendJson(response, status, payload) {
  response.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store"
  });
  response.end(JSON.stringify(payload));
}

function readJson(request) {
  return new Promise((resolve, reject) => {
    let body = "";
    request.on("data", (chunk) => {
      body += chunk;
      if (body.length > 16_384) {
        reject(new Error("Request body is too large."));
        request.destroy();
      }
    });
    request.on("end", () => {
      try {
        resolve(JSON.parse(body || "{}"));
      } catch {
        reject(new Error("Request body must be valid JSON."));
      }
    });
    request.on("error", reject);
  });
}

function isInternalRequest(request) {
  const secret = process.env.SERVICE_SECRET;
  return Boolean(secret) && request.headers["x-service-key"] === secret;
}

function unauthorized(response) {
  sendJson(response, 401, { error: "Authentication required." });
}

function verifyToken(request, response) {
  const authorization = request.headers.authorization || "";
  const token = authorization.startsWith("Bearer ") ? authorization.slice(7) : "";
  if (!token) {
    unauthorized(response);
    return null;
  }
  try {
    return jwt.verify(token, requiredEnv("JWT_SECRET"), { issuer: "stayfinder-auth" });
  } catch {
    unauthorized(response);
    return null;
  }
}

function getServiceUrl(name, fallbackPort) {
  const configured = process.env[`${name}_SERVICE_URL`] || process.env[`${name}_SERVICE_HOST`];
  if (!configured) {
    return `http://127.0.0.1:${fallbackPort}`;
  }
  if (configured.includes("://")) {
    return configured;
  }
  return `${process.env.NODE_ENV === "production" ? "https" : "http"}://${configured}`;
}

async function callService(baseUrl, route, options) {
  const response = await fetch(new URL(route, `${baseUrl.replace(/\/+$/, "")}/`), {
    ...options,
    signal: AbortSignal.timeout(15000),
    headers: {
      "X-Service-Key": requiredEnv("SERVICE_SECRET"),
      ...(options && options.headers)
    }
  });
  const payload = await response.json().catch(() => ({}));
  return { response, payload };
}

async function startService(name, handler, options) {
  try {
    if (options && options.database !== false) {
      await connectDatabase();
    }
    if (options && options.onReady) {
      await options.onReady();
    }
    const port = Number(process.env.PORT) || (options && options.port) || 10000;
    const server = http.createServer(async (request, response) => {
      const url = new URL(request.url, `http://${request.headers.host || "localhost"}`);
      if (url.pathname === "/health") {
        const connected = options && options.database === false ? true : mongoose.connection.readyState === 1;
        return sendJson(response, connected ? 200 : 503, {
          status: connected ? "ok" : "unavailable",
          service: name,
          database: connected ? "connected" : "disconnected"
        });
      }
      if (!isInternalRequest(request)) {
        return sendJson(response, 403, { error: "Requests must pass through the API gateway." });
      }
      try {
        await handler(request, response, url);
      } catch (error) {
        console.error(`[${name}] Request failed:`, error);
        if (!response.headersSent) {
          sendJson(response, 500, { error: "An unexpected service error occurred." });
        } else {
          response.destroy();
        }
      }
    });
    server.listen(port, "0.0.0.0", () => {
      console.log(`${name} listening on port ${port}.`);
    });
  } catch (error) {
    console.error(`[${name}] Startup failed:`, error);
    process.exit(1);
  }
}

module.exports = {
  callService,
  connectDatabase,
  getServiceUrl,
  isInternalRequest,
  readJson,
  requiredEnv,
  sendJson,
  startService,
  verifyToken
};
