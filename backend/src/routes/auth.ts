import { Router } from "express";
import bcrypt from "bcryptjs";
import { createHash, randomBytes } from "node:crypto";
import rateLimit from "express-rate-limit";
import { z } from "zod";
import { env } from "../config/env.js";
import { requireAuth, signToken } from "../middleware/auth.js";
import { HttpError, wrap } from "../lib/http.js";
import { sendMail } from "../lib/mail.js";
import { HOUR } from "../lib/limits.js";
import { normalizePhone } from "../lib/campus.js";
import { activeUniversity } from "../lib/universities.js";
import { PasswordReset, User } from "../models/index.js";

export const authRouter = Router();

const limit = (max: number, windowMs: number) => rateLimit({ windowMs, limit: max, standardHeaders: true, legacyHeaders: false, message: { error: "Too many attempts. Please try again later." } });
const sha = (s: string) => createHash("sha256").update(s).digest("hex");

const password = z.string().min(8, "Password must be at least 8 characters").max(72, "Password is too long");
const email = z.string().trim().toLowerCase().email("Enter a valid email");
// A fake hash, so "no such user" takes as long as "wrong password" (stops guessing which emails exist by timing)
const DUMMY_HASH = bcrypt.hashSync("not-a-real-password", 10);

authRouter.post("/signup", limit(10, HOUR), wrap(async (req, res) => {
  const b = z.object({
    full_name: z.string().trim().min(2, "Enter your full name").max(80),
    phone: z.string().trim(),
    university: z.string().min(1, "Choose your university").max(20),
    email, password, confirm_password: z.string(),
    consent: z.literal(true, { error: "Please accept the phone sharing consent" }),
  }).parse(req.body);
  if (b.password !== b.confirm_password) throw new HttpError(400, "Passwords do not match");
  const phone = normalizePhone(b.phone);
  if (!phone) throw new HttpError(400, "Enter a valid mobile number (01XXXXXXXXX)");
  const uni = await activeUniversity(b.university);
  // The owner account is created with `npm run create-owner`, never through the website
  if (b.email === env.ownerEmail) throw new HttpError(400, "This email can't be used to sign up");
  if (await User.exists({ email: b.email })) throw new HttpError(409, "An account with this email already exists");

  const u = await User.create({
    email: b.email, password_hash: await bcrypt.hash(b.password, 11), full_name: b.full_name, phone, university: uni.code,
    consent_accepted_at: new Date(),
  });
  res.status(201).json({ token: signToken(String(u._id), 0) });
}));

authRouter.post("/login", limit(15, 15 * 60_000), wrap(async (req, res) => {
  const b = z.object({ email, password: z.string().min(1).max(200) }).parse(req.body);
  const u = await User.findOne({ email: b.email });
  const ok = await bcrypt.compare(b.password, u?.password_hash ?? DUMMY_HASH);
  if (!u || !ok) throw new HttpError(401, "Wrong email or password");
  res.json({ token: signToken(String(u._id), u.token_version ?? 0) });
}));

authRouter.post("/forgot", limit(5, HOUR), wrap(async (req, res) => {
  const { email: addr } = z.object({ email }).parse(req.body);
  const u = await User.findOne({ email: addr });
  if (u) {
    const token = randomBytes(32).toString("hex");
    await PasswordReset.deleteMany({ user_id: u._id });
    await PasswordReset.create({ user_id: u._id, token_hash: sha(token), expires_at: new Date(Date.now() + HOUR) });
    await sendMail(u.email, "Reset your CampusBazar password", `Open this link to choose a new password (valid for 1 hour):\n\n${env.frontendUrl}/reset-password?token=${token}\n\nIf you didn't ask for this, ignore this email.`);
  }
  res.json({ ok: true }); // same answer whether or not the email exists
}));

authRouter.post("/reset", limit(10, HOUR), wrap(async (req, res) => {
  const b = z.object({ token: z.string().min(20).max(200), password, confirm_password: z.string() }).parse(req.body);
  if (b.password !== b.confirm_password) throw new HttpError(400, "Passwords do not match");
  const r = await PasswordReset.findOne({ token_hash: sha(b.token), expires_at: { $gt: new Date() } });
  if (!r) throw new HttpError(400, "This link is invalid or expired. Ask for a new one.");
  await User.updateOne({ _id: r.user_id }, { password_hash: await bcrypt.hash(b.password, 11), $inc: { token_version: 1 } });
  await PasswordReset.deleteMany({ user_id: r.user_id });
  res.json({ ok: true });
}));

authRouter.post("/change-password", requireAuth, limit(10, HOUR), wrap(async (req, res) => {
  const b = z.object({ current_password: z.string().min(1).max(200), password, confirm_password: z.string() }).parse(req.body);
  if (b.password !== b.confirm_password) throw new HttpError(400, "Passwords do not match");
  const u = await User.findById(req.auth!.id);
  if (!u || !(await bcrypt.compare(b.current_password, u.password_hash))) throw new HttpError(400, "Your current password is wrong");
  u.password_hash = await bcrypt.hash(b.password, 11);
  u.token_version = (u.token_version ?? 0) + 1;
  await u.save();
  res.json({ token: signToken(String(u._id), u.token_version) }); // new token, so this device stays signed in
}));
