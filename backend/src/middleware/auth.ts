import type { NextFunction, Request, Response } from "express";
import jwt from "jsonwebtoken";
import { env } from "../config/env.js";
import { HttpError } from "../lib/http.js";
import { User, ser } from "../models/index.js";

export type Profile = {
  id: string; email: string; full_name: string; phone: string; university: string; department: string; session: string;
  semester: string; member_role: "student" | "teacher" | "staff"; id_card_file: string | null;
  verification_status: "unverified" | "pending" | "verified" | "rejected"; ever_verified: boolean;
  consent_accepted_at: Date | null; review_note: string | null; banned: boolean; created_at: Date; student_email?: string | null;
};
export type AuthInfo = { id: string; email: string; isAdmin: boolean; isOwner: boolean; profile: Profile };

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express { interface Request { auth?: AuthInfo } }
}

export const signToken = (userId: string, version: number) => jwt.sign({ sub: userId, v: version }, env.jwtSecret, { expiresIn: "14d" });

async function load(req: Request): Promise<AuthInfo | null> {
  const m = /^Bearer (.+)$/.exec(req.headers.authorization ?? "");
  if (!m?.[1]) return null;
  let payload: { sub?: string; v?: number };
  try { payload = jwt.verify(m[1], env.jwtSecret) as { sub?: string; v?: number }; } catch { return null; } // bad or expired token
  if (!payload.sub || !/^[a-f\d]{24}$/i.test(payload.sub)) return null;
  const u = await User.findById(payload.sub).lean();
  if (!u || (u.token_version ?? 0) !== (payload.v ?? 0)) return null; // password was changed: old logins stop working
  const { password_hash: _p, token_version: _t, is_admin, ...rest } = u;
  const isOwner = u.email === env.ownerEmail;
  const profile = ser({ ...rest, id_card_file: u.id_card_file ? String(u.id_card_file) : null }) as unknown as Profile;
  return { id: String(u._id), email: u.email, isAdmin: !!is_admin || isOwner, isOwner, profile };
}

export async function optionalAuth(req: Request, _res: Response, next: NextFunction) {
  try { const a = await load(req); if (a) req.auth = a; next(); } catch (e) { next(e); }
}

export async function requireAuth(req: Request, _res: Response, next: NextFunction) {
  try {
    const a = await load(req);
    if (!a) throw new HttpError(401, "Please sign in");
    req.auth = a; next();
  } catch (e) { next(e); }
}

export function requireVerified(req: Request, _res: Response, next: NextFunction) {
  if (req.auth?.profile.verification_status !== "verified" || req.auth.profile.banned) return next(new HttpError(403, "Only verified members can do this"));
  next();
}

export function requireAdmin(req: Request, _res: Response, next: NextFunction) {
  if (!req.auth?.isAdmin) return next(new HttpError(403, "Admins only"));
  next();
}
