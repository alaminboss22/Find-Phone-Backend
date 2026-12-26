const express = require("express");
const helmet = require("helmet");
const cors = require("cors");
const rateLimit = require("express-rate-limit");
const devicesRouter = require("./routes/devices");
const commandsRouter = require("./routes/commands");

const app = express();
app.set("trust proxy", 1);
app.use(helmet());
const origins = (process.env.CORS_ORIGINS || "").split(",").map(v => v.trim()).filter(Boolean);
app.use(cors({
  origin(origin, callback) {
    if (!origin || origins.length === 0 || origins.includes(origin)) return callback(null, true);
    return callback(new Error("Origin is not allowed by CORS."));
  },
  methods: ["GET", "POST", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization"]
}));
app.use(express.json({ limit: "1mb" }));
app.use(rateLimit({ windowMs: 60 * 1000, limit: 120, standardHeaders: "draft-7", legacyHeaders: false }));

app.get("/", (_req, res) => res.json({ name: "Find Phone API", status: "running", version: "1.0.0" }));
app.get("/health", (_req, res) => res.status(200).json({ ok: true }));
app.use("/api/devices", devicesRouter);
app.use("/api/commands", commandsRouter);

app.use((err, _req, res, _next) => {
  if (err.message === "Origin is not allowed by CORS.") return res.status(403).json({ error: err.message });
  res.status(400).json({ error: "Invalid request." });
});

const port = Number(process.env.PORT) || 10000;
app.listen(port, "0.0.0.0", () => {
  console.log("Find Phone API listening on port " + port);
});
