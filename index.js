// CubeSat Builder server: serves the game files and a leaderboard API.
// No external packages needed. Run with: node server.js
const http = require("http");
const fs = require("fs");
const path = require("path");

const PORT = process.env.PORT || 25119;
const PUBLIC_DIR = path.join(__dirname, "public");
const DATA_FILE = path.join(__dirname, "data", "scores.json");

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon"
};

// Best score per player name: { name: { name, score, built, avgBuildSeconds, updated } }
let scores = {};

function loadScores() {
  try {
    scores = JSON.parse(fs.readFileSync(DATA_FILE, "utf8"));
  } catch (err) {
    scores = {};
  }
}

function saveScores() {
  fs.mkdirSync(path.dirname(DATA_FILE), { recursive: true });
  const tmp = DATA_FILE + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(scores, null, 2));
  fs.renameSync(tmp, DATA_FILE);   // write to a temp file first so a crash cannot corrupt the data
}

// Highest score first. Ties go to the faster average build time.
function ranked() {
  return Object.values(scores).sort((a, b) =>
    b.score - a.score || a.avgBuildSeconds - b.avgBuildSeconds
  );
}

function send(res, code, body, type) {
  const isRaw = typeof body === "string" || Buffer.isBuffer(body);
  res.writeHead(code, {
    "Content-Type": type || "application/json; charset=utf-8",
    "Cache-Control": "no-cache"
  });
  res.end(isRaw ? body : JSON.stringify(body));
}

function cleanName(raw) {
  const name = String(raw || "").replace(/[^A-Za-z0-9 _.-]/g, "").trim().slice(0, 20);
  return name || "Engineer";
}

function handleScorePost(req, res) {
  let body = "";
  req.on("data", chunk => {
    body += chunk;
    if (body.length > 10000) req.destroy();   // refuse very large bodies
  });
  req.on("end", () => {
    let data;
    try { data = JSON.parse(body); } catch (err) { return send(res, 400, { error: "Invalid JSON" }); }

    const name = cleanName(data.name);
    const score = Math.max(0, Math.min(100000, Math.floor(Number(data.score) || 0)));
    const built = Math.max(0, Math.min(10000, Math.floor(Number(data.built) || 0)));
    const avgBuildSeconds = Math.max(0, Math.min(100000, Number(data.avgBuildSeconds) || 0));

    const previous = scores[name];
    if (!previous || score > previous.score) {
      scores[name] = { name, score, built, avgBuildSeconds, updated: Date.now() };
      saveScores();
    }

    const list = ranked();
    const rank = list.findIndex(e => e.name === name) + 1;
    send(res, 200, { rank, total: list.length, top: list.slice(0, 10) });
  });
}

function serveStatic(req, res, pathname) {
  const requested = pathname === "/" ? "/index.html" : pathname;
  const filePath = path.normalize(path.join(PUBLIC_DIR, requested));
  if (!filePath.startsWith(PUBLIC_DIR + path.sep) && filePath !== PUBLIC_DIR) {
    return send(res, 403, "Forbidden", "text/plain; charset=utf-8");
  }
  fs.readFile(filePath, (err, data) => {
    if (err) return send(res, 404, "Not found", "text/plain; charset=utf-8");
    send(res, 200, data, MIME[path.extname(filePath).toLowerCase()] || "application/octet-stream");
  });
}

loadScores();

const server = http.createServer((req, res) => {
  const url = new URL(req.url, "http://localhost");

  if (url.pathname === "/api/leaderboard" && req.method === "GET") {
    const list = ranked();
    return send(res, 200, { top: list.slice(0, 10), total: list.length });
  }
  if (url.pathname === "/api/score" && req.method === "POST") {
    return handleScorePost(req, res);
  }
  if (req.method !== "GET" && req.method !== "HEAD") {
    return send(res, 405, "Method not allowed", "text/plain; charset=utf-8");
  }
  serveStatic(req, res, url.pathname);
});

server.listen(PORT, "0.0.0.0", () => {
  console.log(`CubeSat Builder is running on port ${PORT}`);
});
