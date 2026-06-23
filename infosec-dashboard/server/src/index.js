const path = require("path");
const express = require("express");
const config = require("./config");
const { mountAuth } = require("./auth");
const apiRouter = require("./routes");

async function main() {
  const app = express();
  app.use(express.json({ limit: "5mb" }));

  await mountAuth(app); // sessions, /api/me, /auth/*
  app.use("/api", apiRouter); // protected API

  // Generic error handler for the API.
  app.use((err, req, res, next) => {
    console.error("API error:", err.message);
    if (res.headersSent) return next(err);
    res.status(500).json({ error: "server error" });
  });

  // Serve the built frontend (web/dist) with SPA fallback.
  const webDist = path.join(__dirname, "..", "..", "web", "dist");
  app.use(express.static(webDist));
  app.get("*", (req, res) => {
    if (req.path.startsWith("/api") || req.path.startsWith("/auth")) {
      return res.status(404).json({ error: "not found" });
    }
    res.sendFile(path.join(webDist, "index.html"));
  });

  app.listen(config.port, () => {
    console.log("InfoSec Dashboard server listening on :" + config.port);
    console.log("  auth mode : " + config.authMode + (config.demo ? "  (no CyberArk / no DB required)" : ""));
    console.log("  data store: " + (config.useDb ? "SQL Server (" + config.db.server + ")" : "in-memory demo"));
  });
}

main().catch((e) => {
  console.error("Fatal:", e);
  process.exit(1);
});
