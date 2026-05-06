import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { createBareServer } from "@nebula-services/bare-server-node";
import { server as wisp } from "@mercuryworkshop/wisp-js";
import chalk from "chalk";
import cookieParser from "cookie-parser";
import cors from "cors";
import express from "express";
import basicAuth from "express-basic-auth";
import session from "express-session";
import SessionFileStore from "session-file-store";
import mime from "mime";
import fetch from "node-fetch";
import config from "./config.js";
import {
  isValidCode,
  isCodeClaimed,
  getRegistrationOptions,
  verifyRegistration,
  getAuthenticationOptions,
  verifyAuthentication,
  requireAuth,
} from "./auth.js";

console.log(chalk.yellow("🚀 Starting server..."));

const __dirname = process.cwd();
const server = http.createServer();
const app = express();
const bareServer = createBareServer("/ca/");
const PORT = process.env.PORT || 5000;

if (config.challenge !== false) {
  console.log(chalk.green("🔒 Password protection is enabled!"));
  app.use(basicAuth({ users: config.users, challenge: true }));
}

const FileStore = SessionFileStore(session);
app.use(
  session({
    store: new FileStore({
      path: "./data/sessions",
      ttl: 90 * 24 * 60 * 60,
      retries: 5,
      logFn: () => {},
    }),
    secret: process.env.SESSION_SECRET || "starproxy-secret-change-me",
    resave: false,
    saveUninitialized: false,
    rolling: true,
    cookie: {
      secure: false,
      httpOnly: true,
      maxAge: 90 * 24 * 60 * 60 * 1000,
    },
  })
);

app.set("trust proxy", 1);
app.use(cookieParser());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// ─── STATIC IMAGES ROUTING (FIXES THE 404 ICONS) ──────────────────────────────
// This tells Express to serve the "images" folder at the root level
app.use("/images", express.static(path.join(__dirname, "images")));

// ─── AUTH API ENDPOINTS ──────────────────────────────────────────────────────
app.post("/auth/check-code", (req, res) => {
  const { code } = req.body;
  if (!code || code.length !== 8) return res.status(400).json({ error: "Code must be 8 characters." });
  if (!isValidCode(code)) return res.status(400).json({ error: "Invalid access code." });
  res.json({ claimed: isCodeClaimed(code) });
});

app.post("/auth/register-options", async (req, res) => {
  try { res.json(await getRegistrationOptions(req.body.code, req.hostname)); }
  catch (err) { res.status(500).json({ error: err.message || "Failed to generate registration options." }); }
});

app.post("/auth/register-verify", async (req, res) => {
  try {
    const ok = await verifyRegistration(req.body.code, req.body.response, req.hostname, `${req.protocol}://${req.get("host")}`);
    if (ok) { req.session.authenticated = true; req.session.code = req.body.code.toUpperCase(); }
    res.json({ ok });
  } catch (err) { res.status(500).json({ error: err.message || "Passkey registration failed." }); }
});

app.post("/auth/auth-options", async (req, res) => {
  try { res.json(await getAuthenticationOptions(req.body.code, req.hostname)); }
  catch (err) { res.status(500).json({ error: err.message || "Failed to generate authentication options." }); }
});

app.post("/auth/auth-verify", async (req, res) => {
  try {
    const ok = await verifyAuthentication(req.body.code, req.body.response, req.hostname, `${req.protocol}://${req.get("host")}`);
    if (ok) { req.session.authenticated = true; req.session.code = req.body.code.toUpperCase(); }
    res.json({ ok });
  } catch (err) { res.status(500).json({ error: err.message || "Passkey sign-in failed." }); }
});

// FIX FOR LOGOUT 404: Handle /logout directly
app.get("/logout", (req, res) => {
  req.session.destroy(() => res.redirect("/login"));
});

app.get("/auth/logout", (req, res) => {
  req.session.destroy(() => res.redirect("/login"));
});

// ─── PUBLIC ROUTES ────────────────────────────────────────────────────────────
const publicRoutes = [
  { path: "/login", file: "login.html" },
  { path: "/confirmed", file: "confirmed.html" }
];

publicRoutes.forEach(route => {
  app.get(route.path, (req, res) => {
    if (route.path === "/login" && req.session?.authenticated) return res.redirect("/");
    res.sendFile(path.join(__dirname, "static", route.file));
  });
});

// ─── APPLY AUTH WALL ───────────────────────────────────────────────────────────
app.use(requireAuth);

// ─── PRIVATE ROUTES ──────────────────────────────────────────────────────────
const privateRoutes = [
  { path: "/b", file: "apps.html" },
  { path: "/a", file: "games.html" },
  { path: "/play.html", file: "games.html" },
  { path: "/c", file: "settings.html" },
  { path: "/n", file: "newtab.html" },
  { path: "/emulator.html", file: "emulator.html" },
  { path: "/player.html", file: "player.html" },
  { path: "/fnaf1", file: "fnaf1.html" },
  { path: "/fnaf2", file: "fnaf2.html" },
  { path: "/fnaf3", file: "fnaf3.html" },
  { path: "/fnaf4", file: "fnaf4.html" },
  { path: "/backrooms", file: "backrooms.html" },
  { path: "/basketrandom", file: "basketrandom.html" },
  { path: "/retrobowl", file: "retrobowl.html" },
  { path: "/gdlite", file: "gdlite.html" },
  { path: "/", file: "index.html" },
];

privateRoutes.forEach(route => {
  app.get(route.path, (req, res) => {
    res.sendFile(path.join(__dirname, "static", route.file));
  });
});

// ─── PLAY STATS ───────────────────────────────────────────────────────────────
const STATS_PATH = path.join(__dirname, "data", "play-stats.json");
function readStats() {
  try { return JSON.parse(fs.readFileSync(STATS_PATH, "utf8")); } catch { return {}; }
}
function writeStats(stats) {
  try { fs.writeFileSync(STATS_PATH, JSON.stringify(stats, null, 2)); } catch {}
}

app.post("/api/play", (req, res) => {
  const { name } = req.body;
  if (!name || typeof name !== "string" || name.length > 100) return res.status(400).json({ error: "Invalid." });
  const stats = readStats();
  stats[name] = (stats[name] || 0) + 1;
  writeStats(stats);
  res.json({ ok: true, count: stats[name] });
});

app.get("/api/top-games", (req, res) => {
  const stats = readStats();
  const top = Object.entries(stats)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10)
    .map(([name, count]) => ({ name, count }));
  res.json({ top });
});

// ─── API & UTILITIES ──────────────────────────────────────────────────────────
const onlineUsers = new Map();
app.post("/api/heartbeat", (req, res) => {
  if (req.session?.id) onlineUsers.set(req.session.id, { lastSeen: Date.now(), code: req.session.code });
  res.json({ ok: true });
});

app.get("/e/*", async (req, res, next) => {
  try {
    const baseUrls = { 
        "/e/1/": "https://raw.githubusercontent.com/qrs/x/fixy/", 
        "/e/2/": "https://raw.githubusercontent.com/3v1/V5-Assets/main/", 
        "/e/3/": "https://raw.githubusercontent.com/3v1/V5-Retro/master/" 
    };
    let target;
    for (const [p, b] of Object.entries(baseUrls)) { if (req.path.startsWith(p)) { target = b + req.path.slice(p.length); break; } }
    if (!target) return next();
    const asset = await fetch(target);
    if (!asset.ok) return next();
    const data = Buffer.from(await asset.arrayBuffer());
    res.writeHead(200, { "Content-Type": mime.getType(path.extname(target)) || "application/octet-stream" });
    res.end(data);
  } catch (error) { res.status(500).send("Error"); }
});

app.get("/assets/mathematics/sw.js", (req, res) => {
  res.setHeader("Service-Worker-Allowed", "/");
  res.setHeader("Cache-Control", "no-store");
  res.sendFile(path.join(__dirname, "static", "assets", "mathematics", "sw.js"));
});
app.get("/sw.js", (req, res) => {
  res.setHeader("Service-Worker-Allowed", "/a/");
  res.setHeader("Cache-Control", "no-store");
  res.sendFile(path.join(__dirname, "static", "assets", "mathematics", "sw.js"));
});

// Proxied sites (e.g. dulo.tv) reference /icon-192x192.png via their PWA manifest.
// Serve our own icon so browsers don't log a 404.
app.get("/icon-192x192.png", (req, res) => {
  res.setHeader("Cache-Control", "public, max-age=86400");
  res.sendFile(path.join(__dirname, "static", "assets", "media", "favicon", "main.png"));
});

app.use(express.static(path.join(__dirname, "static"), {
  setHeaders(res, filePath) {
    if (filePath.endsWith(".js")) res.setHeader("Content-Type", "application/javascript");
    else if (filePath.endsWith(".css")) res.setHeader("Content-Type", "text/css");
  },
}));

app.use("/ca", cors({ origin: true }));

// 404 Handler
app.use((req, res) => {
  res.status(404).sendFile(path.join(__dirname, "static", "404.html"));
});

// ── Strip proxy-revealing headers before bare server sees them ─────────────
const PROXY_STRIP_HEADERS = [
  "x-forwarded-for", "x-forwarded-host", "x-forwarded-proto",
  "x-real-ip", "x-real-host", "via", "forwarded",
  "proxy-connection", "cdn-src-ip", "cf-connecting-ip",
  "true-client-ip", "x-cluster-client-ip",
];

function cleanBareHeaders(req) {
  const raw = req.headers["x-bare-headers"];
  if (!raw) return;
  try {
    const bh = JSON.parse(raw);
    PROXY_STRIP_HEADERS.forEach(h => delete bh[h]);
    // Ensure a realistic desktop Chrome UA if the browser sent none
    if (!bh["user-agent"]) {
      bh["user-agent"] = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36";
    }
    // Inject a plausible referer from the target host if none present,
    // so sites that gate assets behind a same-origin referer check pass through.
    if (!bh["referer"]) {
      const proto = req.headers["x-bare-protocol"] || "https:";
      const host  = req.headers["x-bare-host"];
      if (host) bh["referer"] = `${proto}//${host}/`;
    }
    req.headers["x-bare-headers"] = JSON.stringify(bh);
  } catch (_) {}
}

// Server Listeners
server.on("request", (req, res) => {
  if (bareServer.shouldRoute(req)) {
    cleanBareHeaders(req);
    bareServer.routeRequest(req, res);
  } else {
    app(req, res);
  }
});

server.on("upgrade", (req, socket, head) => {
  if (req.url.startsWith("/wisp/")) {
    wisp.routeRequest(req, socket, head);
  } else if (bareServer.shouldRoute(req)) {
    bareServer.routeUpgrade(req, socket, head);
  } else {
    socket.end();
  }
});

server.listen({ port: PORT }, () => {
  console.log(chalk.green(`🌍 Server is running on port ${PORT}`));
});