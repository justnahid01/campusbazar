import rateLimit from "express-rate-limit";

/** Limit per signed-in USER (not per IP), so a whole campus on one Wi-Fi doesn't share a bucket. Use after requireAuth. */
export const perUser = (limit: number, windowMs: number) =>
  rateLimit({
    windowMs, limit, standardHeaders: true, legacyHeaders: false,
    keyGenerator: (req) => req.auth?.id ?? req.ip ?? "anon",
    message: { error: "Too many attempts. Please try again later." },
  });
export const HOUR = 60 * 60_000;
export const DAY = 24 * HOUR;
