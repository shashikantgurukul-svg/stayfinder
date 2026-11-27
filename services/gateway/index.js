const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");
const { callService, getServiceUrl, readJson, sendJson } = require("../shared");

const publicDir = path.join(__dirname, "..", "..", "dist");
const port = Number(process.env.PORT) || 10000;
const mimeTypes = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".svg": "image/svg+xml",
  ".json": "application/json; charset=utf-8"
};
const routes = [
  { method: "POST", pattern: /^\/api\/auth\/register$/, service: "AUTH", port: 4101, route: "/auth/register" },
  { method: "POST", pattern: /^\/api\/auth\/login$/, service: "AUTH", port: 4101, route: "/auth/login" },
  { method: "GET", pattern: /^\/api\/auth\/me$/, service: "AUTH", port: 4101, route: "/auth/me" },
  { method: "GET", pattern: /^\/api\/auth\/favorites$/, service: "AUTH", port: 4101, route: "/auth/favorites" },
  { method: "PUT", pattern: /^\/api\/auth\/favorites$/, service: "AUTH", port: 4101, route: "/auth/favorites" },
  { method: "POST", pattern: /^\/api\/host-applications$/, service: "LISTING", port: 4102, route: "/host-applications" },
  { method: "POST", pattern: /^\/api\/payments\/verify$/, service: "PAYMENT", port: 4104, route: "/payments/verify" },
  { method: "POST", pattern: /^\/api\/bookings$/, service: "BOOKING", port: 4103, route: "/bookings" },
  { method: "GET", pattern: /^\/api\/bookings$/, service: "BOOKING", port: 4103, route: "/bookings" },
  { method: "GET", pattern: /^\/api\/listings$/, service: "LISTING", port: 4102, route: "/listings" },
  { method: "GET", pattern: /^\/api\/listings\/([a-z0-9-]+)$/, service: "LISTING", port: 4102, route: "/listings/$1" }
];

async function proxyApi(request, response, url) {
  const definition = routes.find((candidate) =>
    candidate.method === request.method && candidate.pattern.test(url.pathname)
  );
  if (!definition) {
    return sendJson(response, 404, { error: "API route not found." });
  }
  const match = url.pathname.match(definition.pattern);
  const upstreamRoute = definition.route.replace("$1", match[1] || "") + url.search;
  const headers = {};
  if (request.headers.authorization) headers.Authorization = request.headers.authorization;
  let options = { method: request.method, headers };
  if (request.method !== "GET" && request.method !== "HEAD") {
    let body;
    try { body = await readJson(request); } catch (error) {
      return sendJson(response, 400, { error: error.message });
    }
    options = {
      ...options,
      headers: { ...headers, "Content-Type": "application/json" },
      body: JSON.stringify(body)
    };
  }

  try {
    const result = await callService(
      getServiceUrl(definition.service, definition.port),
      upstreamRoute,
      options
    );
    return sendJson(response, result.response.status, result.payload);
  } catch (error) {
    console.error(`[gateway] ${definition.service} service request failed:`, error);
    return sendJson(response, 502, { error: "A backend service is temporarily unavailable." });
  }
}

const server = http.createServer(async (request, response) => {
  const url = new URL(request.url, `http://${request.headers.host || "localhost"}`);
  if (url.pathname === "/health") {
    return sendJson(response, 200, { status: "ok", service: "gateway" });
  }
  if (url.pathname.startsWith("/api/")) {
    return proxyApi(request, response, url);
  }
  if (request.method !== "GET" && request.method !== "HEAD") {
    response.writeHead(405, { Allow: "GET, HEAD" });
    return response.end("Method not allowed.");
  }
  const requestedPath = url.pathname === "/" ? "/index.html" : url.pathname;
  const filePath = path.resolve(publicDir, `.${requestedPath}`);
  if (!filePath.startsWith(`${publicDir}${path.sep}`)) {
    response.writeHead(403);
    return response.end("Forbidden.");
  }
  fs.readFile(filePath, (error, content) => {
    if (error && error.code === "ENOENT" && (path.extname(filePath) === "" || path.extname(filePath) === ".html")) {
      return fs.readFile(path.join(publicDir, "index.html"), (fallbackError, fallbackContent) => {
        if (fallbackError) {
          response.writeHead(500);
          return response.end("Unable to read the requested file.");
        }
        response.writeHead(200, {
          "Content-Type": "text/html; charset=utf-8",
          "Cache-Control": "no-cache"
        });
        return response.end(request.method === "HEAD" ? undefined : fallbackContent);
      });
    }
    if (error) {
      response.writeHead(error.code === "ENOENT" ? 404 : 500);
      return response.end(error.code === "ENOENT" ? "Not found." : "Unable to read the requested file.");
    }
    response.writeHead(200, {
      "Content-Type": mimeTypes[path.extname(filePath)] || "application/octet-stream",
      "Cache-Control": "no-cache"
    });
    return response.end(request.method === "HEAD" ? undefined : content);
  });
});

server.listen(port, "0.0.0.0", () => {
  console.log(`Stayfinder gateway listening on port ${port}.`);
});
