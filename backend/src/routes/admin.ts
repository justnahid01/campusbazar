import { Router, type Request, type Response } from "express";
import { z } from "zod";
import mongoose from "mongoose";
import { bucket, ID_BUCKET } from "../config/db.js";
import { requireAdmin, requireAuth } from "../middleware/auth.js";
import { HttpError, objectId, wrap } from "../lib/http.js";
import { dropIdPhoto } from "../lib/images.js";
import { env } from "../config/env.js";
import { softDeleteListing } from "./listings.js";
import { Ad, CrossCampusRequest, Listing, Notice, Report, University, User, VerificationRequest, ser } from "../models/index.js";

export const adminRouter = Router();
adminRouter.use(requireAuth, requireAdmin);
const PAGE = 50;

const pageOf = (req: Request) => z.coerce.number().int().min(0).max(10_000).catch(0).parse(req.query["page"]);
/** Sends one page of a list: { items, hasMore }. `fetch` must return PAGE+1 rows at most. */
async function sendPage<T>(req: Request, res: Response, fetch: (skip: number, limit: number) => Promise<T[]>, map: (r: T) => unknown = (r) => r) {
  const rows = await fetch(pageOf(req) * PAGE, PAGE + 1);
  res.json({ items: rows.slice(0, PAGE).map(map), hasMore: rows.length > PAGE });
}
const byId = <T extends { _id: unknown }>(rows: T[]) => new Map(rows.map((r) => [String(r._id), r]));

adminRouter.get("/stats", wrap(async (_req, res) => {
  const [members, verified, pending, listings, hidden, reports] = await Promise.all([
    User.countDocuments(),
    User.countDocuments({ verification_status: "verified" }),
    VerificationRequest.countDocuments({ status: "pending" }),
    Listing.countDocuments({ hidden: false, deleted_at: null, status: { $ne: "sold" } }),
    Listing.countDocuments({ hidden: true, deleted_at: null }),
    Report.countDocuments({ status: "open" }),
  ]);
  res.json({ members, verified, pending, listings, hidden, reports });
}));

/**
 * Who may be changed? Nobody can touch the owner. Other admins can only be changed by the owner.
 * (You also can't change your own account from here.)
 */
async function assertCanManage(req: Request, targetId: string) {
  if (targetId === req.auth!.id) throw new HttpError(400, "You can't change your own account here");
  const t = await User.findById(targetId).select("email is_admin").lean();
  if (!t) throw new HttpError(404, "Member not found");
  if (t.email === env.ownerEmail) throw new HttpError(403, "The owner's account can't be changed");
  if (t.is_admin && !req.auth!.isOwner) throw new HttpError(403, "Only the owner can change another admin");
}

/** Close a member's open requests (used when an admin changes their status by hand or bans them). */
async function closeOpenRequests(userId: string, note: string) {
  const open = await VerificationRequest.find({ user_id: userId, status: "pending" }).select("id_card_file").lean();
  if (!open.length) return;
  await VerificationRequest.updateMany({ _id: { $in: open.map((o) => o._id) } }, { status: "rejected", admin_note: note, reviewed_at: new Date() });
  for (const o of open) await dropIdPhoto(o.id_card_file);
}

// ---------- Verification queue ----------
adminRouter.get("/verifications", wrap(async (req, res) => {
  await sendPage(req, res, (skip, limit) => VerificationRequest.find({ status: "pending" }).sort({ created_at: 1, _id: 1 }).skip(skip).limit(limit)
    .select("-id_card_file -status -admin_note -reviewed_by -user_id").lean(), (r) => ser(r));
}));
// The ID photo is private: only an admin can fetch it, and only through this route.
adminRouter.get("/verifications/:id/id-card", wrap(async (req, res) => {
  const r = await VerificationRequest.findById(objectId.parse(req.params["id"])).select("id_card_file").lean();
  if (!r) throw new HttpError(404, "Not found");
  const files = await bucket(ID_BUCKET).find({ _id: r.id_card_file }).toArray();
  if (!files.length) throw new HttpError(404, "This ID photo no longer exists");
  res.set({ "Content-Type": "image/jpeg", "Cache-Control": "private, no-store" });
  bucket(ID_BUCKET).openDownloadStream(r.id_card_file as mongoose.Types.ObjectId).on("error", () => res.end()).pipe(res);
}));
adminRouter.post("/verifications/:id/review", wrap(async (req, res) => {
  const id = objectId.parse(req.params["id"]);
  const b = z.object({ approve: z.boolean(), note: z.string().max(300).default("") }).parse(req.body);
  const r = await VerificationRequest.findOne({ _id: id, status: "pending" }).lean();
  if (!r) throw new HttpError(404, "Request not found or already reviewed");
  const p = await User.findById(r.user_id).select("banned id_card_file").lean();
  if (!p) throw new HttpError(404, "Member not found");
  if (p.banned) throw new HttpError(400, "This member is banned");

  await VerificationRequest.updateOne({ _id: id }, { status: b.approve ? "approved" : "rejected", admin_note: b.note, reviewed_by: req.auth!.id, reviewed_at: new Date() });
  if (b.approve) {
    // only now do the requested details become the member's real details
    await User.updateOne({ _id: r.user_id }, {
      full_name: r.full_name, phone: r.phone, university: r.university, department: r.department, session: r.session, semester: r.semester,
      member_role: r.member_role, id_card_file: r.id_card_file, verification_status: "verified", ever_verified: true, review_note: b.note || null,
    });
    if (String(p.id_card_file) !== String(r.id_card_file)) await dropIdPhoto(p.id_card_file);
  } else {
    // A rejected UPDATE changes nothing (the member stays verified with their old details). A rejected first-time request marks them rejected.
    if (r.kind === "initial") await User.updateOne({ _id: r.user_id }, { verification_status: "rejected", review_note: b.note || null });
    await dropIdPhoto(r.id_card_file);
  }
  res.json({ ok: true });
}));

// ---------- Members ----------
adminRouter.get("/members", wrap(async (req, res) => {
  await sendPage(req, res, (skip, limit) => User.find().sort({ created_at: -1, _id: 1 }).skip(skip).limit(limit)
    .select("full_name phone department session member_role verification_status banned is_admin").lean(), (m) => ser(m));
}));
adminRouter.put("/members/:id/status", wrap(async (req, res) => {
  const id = objectId.parse(req.params["id"]);
  const b = z.object({ status: z.enum(["unverified", "pending", "verified", "rejected"]), note: z.string().max(300).default("") }).parse(req.body);
  await assertCanManage(req, id);
  const p = await User.findById(id).select("banned").lean();
  if (!p) throw new HttpError(404, "Member not found");
  if (p.banned && b.status !== "rejected") throw new HttpError(400, "This member is banned. Unban them first.");
  await closeOpenRequests(id, "Closed because an admin changed the status");
  await User.updateOne({ _id: id }, { verification_status: b.status, review_note: b.note || null, ...(b.status === "verified" && { ever_verified: true }) });
  res.json({ ok: true });
}));
adminRouter.put("/members/:id/ban", wrap(async (req, res) => {
  const id = objectId.parse(req.params["id"]);
  const b = z.object({ banned: z.boolean(), note: z.string().max(300).default("") }).parse(req.body);
  await assertCanManage(req, id);
  if (b.banned) {
    await closeOpenRequests(id, "Closed because the member was banned");
    await User.updateOne({ _id: id }, { banned: true, verification_status: "rejected", review_note: b.note || "Banned by an admin" });
  } else {
    await User.updateOne({ _id: id }, { banned: false, review_note: null }); // stays "rejected" until they are re-approved
  }
  res.json({ ok: true });
}));
adminRouter.put("/members/:id/admin", wrap(async (req, res) => {
  const id = objectId.parse(req.params["id"]);
  const { admin } = z.object({ admin: z.boolean() }).parse(req.body);
  if (!req.auth!.isOwner) throw new HttpError(403, "Only the owner can add or remove admins");
  await assertCanManage(req, id);
  await User.updateOne({ _id: id }, { is_admin: admin });
  res.json({ ok: true });
}));

// ---------- Listings ----------
adminRouter.get("/listings", wrap(async (req, res) => {
  await sendPage(req, res, async (skip, limit) => {
    const rows = await Listing.find({ deleted_at: null }).sort({ created_at: -1, _id: 1 }).skip(skip).limit(limit).select("title price status hidden created_at seller_id").lean();
    const sellers = byId(await User.find({ _id: { $in: rows.map((r) => r.seller_id) } }).select("full_name").lean());
    return rows.map((r) => ({ ...ser(r)!, profiles: { full_name: sellers.get(String(r.seller_id))?.full_name ?? "" } }));
  });
}));
adminRouter.patch("/listings/:id", wrap(async (req, res) => {
  const b = z.object({ status: z.enum(["available", "reserved", "sold"]).optional(), hidden: z.boolean().optional() }).parse(req.body);
  await Listing.updateOne({ _id: objectId.parse(req.params["id"]) }, b);
  res.json({ ok: true });
}));
adminRouter.delete("/listings/:id", wrap(async (req, res) => {
  await softDeleteListing(objectId.parse(req.params["id"]));
  res.json({ ok: true });
}));

// ---------- Reports ----------
adminRouter.get("/reports", wrap(async (req, res) => {
  await sendPage(req, res, async (skip, limit) => {
    const rows = await Report.find({ status: "open" }).sort({ created_at: 1, _id: 1 }).skip(skip).limit(limit).select("listing_id listing_title reason details created_at").lean();
    const ls = byId(await Listing.find({ _id: { $in: rows.map((r) => r.listing_id).filter(Boolean) } }).select("hidden deleted_at").lean());
    return rows.map((r) => { const l = r.listing_id ? ls.get(String(r.listing_id)) : undefined; return { ...ser(r)!, listings: l ? { hidden: l.hidden, deleted_at: l.deleted_at } : null }; });
  });
}));
adminRouter.post("/reports/:id", wrap(async (req, res) => {
  const id = objectId.parse(req.params["id"]);
  const b = z.object({ action: z.enum(["hide", "dismiss"]) }).parse(req.body);
  const r = await Report.findById(id).select("listing_id").lean();
  if (!r) throw new HttpError(404, "Report not found");
  if (b.action === "hide") {
    if (r.listing_id) {
      await Listing.updateOne({ _id: r.listing_id }, { hidden: true });
      await Report.updateMany({ listing_id: r.listing_id, status: "open" }, { status: "resolved" }); // every open report about this item
    } else await Report.updateOne({ _id: id }, { status: "resolved" });
  } else await Report.updateOne({ _id: id }, { status: "dismissed" });
  res.json({ ok: true });
}));

// ---------- Cross-campus requests ----------
adminRouter.get("/requests", wrap(async (req, res) => {
  await sendPage(req, res, async (skip, limit) => {
    const rows = await CrossCampusRequest.find().sort({ created_at: -1, _id: 1 }).skip(skip).limit(limit).lean();
    const ls = byId(await Listing.find({ _id: { $in: rows.map((r) => r.listing_id) } }).select("title university").lean());
    const us = byId(await User.find({ _id: { $in: rows.map((r) => r.buyer_id) } }).select("full_name phone university").lean());
    return rows.map((r) => {
      const l = ls.get(String(r.listing_id)); const u = us.get(String(r.buyer_id));
      return { id: String(r._id), message: r.message, offered_price: r.offered_price, status: r.status, created_at: r.created_at,
        listings: l ? { id: String(l._id), title: l.title, university: l.university } : null,
        profiles: u ? { full_name: u.full_name, phone: u.phone, university: u.university } : null };
    });
  });
}));
adminRouter.patch("/requests/:id", wrap(async (req, res) => {
  const { status } = z.object({ status: z.enum(["new", "contacting", "agreed", "completed", "cancelled"]) }).parse(req.body);
  await CrossCampusRequest.updateOne({ _id: objectId.parse(req.params["id"]) }, { status });
  res.json({ ok: true });
}));

// ---------- Notices ----------
adminRouter.get("/notices", wrap(async (req, res) => {
  await sendPage(req, res, (skip, limit) => Notice.find().sort({ created_at: -1, _id: 1 }).skip(skip).limit(limit).lean(), (n) => ser(n));
}));
adminRouter.post("/notices", wrap(async (req, res) => {
  const { message } = z.object({ message: z.string().trim().min(1).max(200) }).parse(req.body);
  await Notice.create({ message });
  res.status(201).json({ ok: true });
}));
adminRouter.patch("/notices/:id", wrap(async (req, res) => {
  const { active } = z.object({ active: z.boolean() }).parse(req.body);
  await Notice.updateOne({ _id: objectId.parse(req.params["id"]) }, { active });
  res.json({ ok: true });
}));
adminRouter.delete("/notices/:id", wrap(async (req, res) => {
  await Notice.deleteOne({ _id: objectId.parse(req.params["id"]) });
  res.json({ ok: true });
}));

// ---------- Ads ----------
const httpUrl = z.string().url().refine((u) => /^https?:\/\//.test(u), "Must start with http:// or https://");
adminRouter.get("/ads", wrap(async (req, res) => {
  await sendPage(req, res, (skip, limit) => Ad.find().sort({ created_at: -1, _id: 1 }).skip(skip).limit(limit).lean(), (a) => ser(a));
}));
adminRouter.post("/ads", wrap(async (req, res) => {
  const b = z.object({
    advertiser: z.string().trim().min(1).max(80), headline: z.string().trim().min(1).max(100), body: z.string().max(300).default(""),
    link_url: httpUrl.optional().or(z.literal("")).transform((v) => v || null),
    image_url: httpUrl.optional().or(z.literal("")).transform((v) => v || null),
    ends_on: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().or(z.literal("")).transform((v) => v || null),
  }).parse(req.body);
  await Ad.create(b);
  res.status(201).json({ ok: true });
}));
adminRouter.patch("/ads/:id", wrap(async (req, res) => {
  const { active } = z.object({ active: z.boolean() }).parse(req.body);
  await Ad.updateOne({ _id: objectId.parse(req.params["id"]) }, { active });
  res.json({ ok: true });
}));
adminRouter.delete("/ads/:id", wrap(async (req, res) => {
  await Ad.deleteOne({ _id: objectId.parse(req.params["id"]) });
  res.json({ ok: true });
}));

// ---------- Universities (OWNER only) ----------
function requireOwner(req: Request) { if (!req.auth!.isOwner) throw new HttpError(403, "Only the owner can manage universities"); }
const domain = z.string().trim().toLowerCase().regex(/^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/, "Email ending must look like ku.ac.bd (no @, no spaces)");
const uniBody = z.object({
  name: z.string().trim().min(3).max(120),
  email_domains: z.array(domain).max(5).default([]),
  departments: z.array(z.string().trim().min(1).max(60)).max(120).default([]).transform((d) => [...new Set(d)]),
  pickup_spots: z.array(z.string().trim().min(1).max(80)).min(1, "Add at least one campus pickup spot").max(40).transform((d) => [...new Set(d)]),
});
adminRouter.get("/universities", wrap(async (req, res) => {
  requireOwner(req);
  const rows = await University.find().sort({ name: 1 }).lean();
  const counts = await User.aggregate<{ _id: string; n: number }>([{ $group: { _id: "$university", n: { $sum: 1 } } }]);
  const n = new Map(counts.map((c) => [c._id, c.n]));
  res.json({ items: rows.map((u) => ({ ...ser(u)!, members: n.get(u.code) ?? 0 })) });
}));
adminRouter.post("/universities", wrap(async (req, res) => {
  requireOwner(req);
  const b = uniBody.extend({ code: z.string().trim().toUpperCase().regex(/^[A-Z0-9]{2,12}$/, "Short name: 2-12 letters or numbers, e.g. KU") }).parse(req.body);
  if (await University.exists({ code: b.code })) throw new HttpError(409, "A university with this short name already exists");
  await University.create(b);
  res.status(201).json({ ok: true });
}));
adminRouter.put("/universities/:id", wrap(async (req, res) => {
  requireOwner(req);
  const b = uniBody.extend({ active: z.boolean() }).parse(req.body);
  const r = await University.updateOne({ _id: objectId.parse(req.params["id"]) }, b);
  if (!r.matchedCount) throw new HttpError(404, "University not found");
  res.json({ ok: true });
}));
adminRouter.delete("/universities/:id", wrap(async (req, res) => {
  requireOwner(req);
  const u = await University.findById(objectId.parse(req.params["id"])).lean();
  if (!u) throw new HttpError(404, "University not found");
  if ((await User.exists({ university: u.code })) || (await Listing.exists({ university: u.code }))) throw new HttpError(400, "This university has members or items. Switch it off instead of deleting it.");
  await University.deleteOne({ _id: u._id });
  res.json({ ok: true });
}));
