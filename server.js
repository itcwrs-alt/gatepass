const http = require("http");
const fs = require("fs");
const path = require("path");

const PORT = Number(process.env.PORT || 8080);
const ROOT = __dirname;
const PUBLIC_DIR = path.join(ROOT, "public");
const DATA_DIR = process.env.DATA_DIR || path.join(ROOT, "data");
const PASSES_FILE = path.join(DATA_DIR, "passes.json");
const USERNAME = process.env.APP_USERNAME || "admin";
const PASSWORD = process.env.APP_PASSWORD || "admin123";
const SESSION_COOKIE = "railway_gate_pass_session";
const SESSION_VALUE = Buffer.from(`${USERNAME}:${PASSWORD}`).toString("base64url");

const mimeTypes = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".txt": "text/plain; charset=utf-8"
};

function ensureDataFile() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(PASSES_FILE)) {
    fs.writeFileSync(PASSES_FILE, "[]", "utf8");
  }
}

function readPasses() {
  ensureDataFile();
  try {
    const records = JSON.parse(fs.readFileSync(PASSES_FILE, "utf8"));
    return Array.isArray(records) ? records : [];
  } catch {
    return [];
  }
}

function writePasses(records) {
  ensureDataFile();
  fs.writeFileSync(PASSES_FILE, JSON.stringify(records.slice(0, 1000), null, 2), "utf8");
}

function sendJson(response, statusCode, payload) {
  response.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store"
  });
  response.end(JSON.stringify(payload));
}

function sendText(response, statusCode, contentType, text) {
  response.writeHead(statusCode, { "Content-Type": contentType });
  response.end(text);
}

function redirect(response, location) {
  response.writeHead(302, { Location: location });
  response.end();
}

function parseCookies(request) {
  return Object.fromEntries(
    String(request.headers.cookie || "")
      .split(";")
      .map((cookie) => cookie.trim().split("="))
      .filter((parts) => parts.length === 2)
  );
}

function isLoggedIn(request) {
  return parseCookies(request)[SESSION_COOKIE] === SESSION_VALUE;
}

function setLoginCookie(response) {
  response.setHeader(
    "Set-Cookie",
    `${SESSION_COOKIE}=${SESSION_VALUE}; HttpOnly; SameSite=Lax; Path=/; Max-Age=28800`
  );
}

function clearLoginCookie(response) {
  response.setHeader(
    "Set-Cookie",
    `${SESSION_COOKIE}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0`
  );
}

function readBody(request) {
  return new Promise((resolve, reject) => {
    let body = "";
    request.on("data", (chunk) => {
      body += chunk;
      if (body.length > 1_000_000) {
        request.destroy();
        reject(new Error("Request too large"));
      }
    });
    request.on("end", () => resolve(body));
    request.on("error", reject);
  });
}

function cleanPass(pass) {
  const allowedFields = [
    "passNo", "passType", "date", "validUpto", "workshop", "section",
    "personName", "mobile", "idProof", "vehicleNo", "company", "purpose",
    "items", "quantity", "referenceNo", "issuedBy", "approvedBy"
  ];

  return Object.fromEntries(
    allowedFields.map((field) => [field, String(pass[field] || "").slice(0, 2000)])
  );
}

function serveStatic(request, response) {
  const requestUrl = new URL(request.url, `http://${request.headers.host}`);
  const relativePath = decodeURIComponent(requestUrl.pathname).replace(/^\/+/, "") || "index.html";
  const filePath = path.normalize(path.join(PUBLIC_DIR, relativePath));

  if (!filePath.startsWith(PUBLIC_DIR)) {
    sendText(response, 403, "text/plain; charset=utf-8", "Forbidden");
    return;
  }

  fs.readFile(filePath, (error, content) => {
    if (error) {
      sendText(response, 404, "text/plain; charset=utf-8", "Not found");
      return;
    }

    response.writeHead(200, {
      "Content-Type": mimeTypes[path.extname(filePath)] || "application/octet-stream"
    });
    response.end(content);
  });
}

const server = http.createServer(async (request, response) => {
  const requestUrl = new URL(request.url, `http://${request.headers.host}`);

  try {
    if (requestUrl.pathname === "/health") {
      sendJson(response, 200, { ok: true });
      return;
    }

    if (requestUrl.pathname === "/login" && request.method === "GET") {
      serveStatic({ ...request, url: "/login.html", headers: request.headers }, response);
      return;
    }

    if (requestUrl.pathname === "/login" && request.method === "POST") {
      const body = await readBody(request);
      const params = new URLSearchParams(body);
      const username = params.get("username") || "";
      const password = params.get("password") || "";

      if (username === USERNAME && password === PASSWORD) {
        setLoginCookie(response);
        redirect(response, "/");
      } else {
        redirect(response, "/login?error=1");
      }
      return;
    }

    if (requestUrl.pathname === "/logout") {
      clearLoginCookie(response);
      redirect(response, "/login");
      return;
    }

    if (!isLoggedIn(request)) {
      if (requestUrl.pathname.startsWith("/api/")) {
        sendJson(response, 401, { ok: false, error: "Login required" });
      } else {
        redirect(response, "/login");
      }
      return;
    }

    if (requestUrl.pathname === "/api/passes" && request.method === "GET") {
      sendJson(response, 200, readPasses().slice(0, 50));
      return;
    }

    if (requestUrl.pathname === "/api/passes" && request.method === "POST") {
      const body = await readBody(request);
      const pass = cleanPass(JSON.parse(body || "{}"));
      const records = readPasses().filter((record) => record.passNo !== pass.passNo);
      writePasses([{ ...pass, savedAt: new Date().toISOString() }, ...records]);
      sendJson(response, 201, { ok: true });
      return;
    }

    serveStatic(request, response);
  } catch {
    sendJson(response, 500, { ok: false, error: "Server error" });
  }
});

server.listen(PORT, "0.0.0.0", () => {
  console.log(`Railway Gate Pass app running on port ${PORT}`);
});
