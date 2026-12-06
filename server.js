require("dotenv").config();
const express = require("express");
const path = require("path");

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.static(path.join(__dirname, "public"), { extensions: ["html"] }));

app.get("/api/health", (_req, res) => {
  res.json({ ok: true, measuredSource: "not-configured", modelSource: "Open-Meteo" });
});

// No API key, account, or secret is required for this source.
// Open-Meteo provides modelled estimates only, not station measurements.
app.get("/api/openaq/nearby", (_req, res) => {
  res.status(410).json({
    error: "منبع OpenAQ از این نسخه حذف شده است.",
    measuredData: false
  });
});

app.get("*", (_req, res) => res.sendFile(path.join(__dirname, "public", "index.html")));
app.listen(PORT, () => console.log(`Atashi Bebin is running on http://localhost:${PORT}`));
