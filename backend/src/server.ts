import express from "express";
import cors from "cors";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import { env } from "./config/env.js";
import { connectDb } from "./config/db.js";
import { errorHandler } from "./lib/http.js";
import { authRouter } from "./routes/auth.js";
import { meRouter } from "./routes/me.js";
import { listingsRouter } from "./routes/listings.js";
import { adminRouter } from "./routes/admin.js";
import { miscRouter } from "./routes/misc.js";
import { filesRouter } from "./routes/files.js";

const app = express();
app.set("trust proxy", 1);
// "cross-origin" so the website (another address) may show photos served by the API
app.use(helmet({ crossOriginResourcePolicy: { policy: "cross-origin" } }));
app.use(cors({ origin: env.frontendUrl }));
app.use(express.json({ limit: "100kb" }));
// Per IP address: a loose safety net (many students share one campus Wi-Fi).
// Strict limits are per signed-in USER and live inside the routes (see lib/limits.ts).
app.use(rateLimit({ windowMs: 15 * 60_000, limit: 3000, standardHeaders: true, legacyHeaders: false }));

app.get("/api/health", (_req, res) => res.json({ ok: true }));
app.use("/api/auth", authRouter);
app.use("/api/me", meRouter);
app.use("/api/listings", listingsRouter);
app.use("/api/admin", adminRouter);
app.use("/api/files", filesRouter);
app.use("/api", miscRouter);
app.use((_req, res) => res.status(404).json({ error: "Not found" }));
app.use(errorHandler);

connectDb()
  .then(async () => {
    const { User } = await import("./models/index.js");
    console.log(`👑 Owner email (from backend/.env): ${env.ownerEmail}`);
    if (!(await User.exists({ email: env.ownerEmail }))) console.log(`⚠️  No account exists for ${env.ownerEmail} yet. Run:  npm run create-owner`);
    app.listen(env.port, () => console.log(`✅ CampusBazar API running on http://localhost:${env.port}`));
  })
  .catch((e) => { console.error("\n❌ Could not connect to MongoDB. Is it running? Is MONGODB_URI in backend/.env correct?\n", (e as Error).message); process.exit(1); });
