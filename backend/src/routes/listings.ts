import { Router } from "express";
import multer from "multer";
import { z } from "zod";
import { LISTING_BUCKET } from "../config/db.js";
import { optionalAuth, requireAuth, requireVerified } from "../middleware/auth.js";
import { escapeRegex, HttpError, objectId, wrap } from "../lib/http.js";
import { fileUrl, prepareImages, removeFiles, storeImage } from "../lib/images.js";
import { DAY, HOUR, perUser } from "../lib/limits.js";
import { CATEGORIES, CONDITIONS } from "../lib/campus.js";
import { activeUniversity } from "../lib/universities.js";
import { CrossCampusRequest, Listing, Report, Saved, User, ser } from "../models/index.js";

export const listingsRouter = Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 8 * 1024 * 1024, files: 5 } });
const PAGE = 24;

type Card = { _id: unknown; title: string; price: number; negotiable: boolean; pickup_spot: string; images: string[]; status: string; university: string; condition: string; created_at: Date };
export const toCard = (l: Card) => ({
  id: String(l._id), title: l.title, price: l.price, negotiable: l.negotiable, pickup_spot: l.pickup_spot, status: l.status,
  university: l.university, condition: l.condition, created_at: l.created_at, image: l.images[0] ? fileUrl(l.images[0]) : null,
});

const feedQuery = z.object({
  q: z.string().max(100).optional(),
  cat: z.enum(CATEGORIES).optional(),
  dept: z.string().max(60).optional(),
  uni: z.string().max(20).optional(),
  free: z.enum(["1"]).optional(),
  sort: z.enum(["new", "low", "high"]).default("new"),
  page: z.coerce.number().int().min(0).max(1000).default(0),
});

// ---------- Public feed (only items from currently-verified sellers) ----------
listingsRouter.get("/", optionalAuth, wrap(async (req, res) => {
  const s = feedQuery.parse(req.query);
  const and: Record<string, unknown>[] = [{ hidden: false, deleted_at: null, status: { $ne: "sold" } }];
  const myUni = req.auth?.profile.university;
  if (s.uni) and.push({ university: s.uni.toUpperCase() });
  // items marked "my campus only" are shown only to members of that same university
  and.push(myUni ? { $or: [{ allow_cross_campus: true }, { university: myUni }] } : { allow_cross_campus: true });
  if (s.free) and.push({ price: 0 });
  if (s.cat) and.push({ category: s.cat });
  if (s.dept) and.push({ department: { $in: [s.dept, ""] } }); // "" = item for all departments
  if (s.q) {
    // keep letters, combining marks (needed for Bangla vowel signs), numbers and spaces
    const t = s.q.replace(/[^\p{L}\p{M}\p{N}\s]/gu, " ").trim();
    if (t) { const re = new RegExp(escapeRegex(t), "i"); and.push({ $or: [{ title: re }, { description: re }] }); }
  }
  // _id is a tie-breaker: without it, items with the same price/time could repeat or vanish between pages
  const sort: Record<string, 1 | -1> = s.sort === "low" ? { price: 1, _id: 1 } : s.sort === "high" ? { price: -1, _id: 1 } : { created_at: -1, _id: 1 };
  const rows = await Listing.aggregate<Card>([
    { $match: { $and: and } },
    { $lookup: { from: "users", localField: "seller_id", foreignField: "_id", pipeline: [{ $project: { verification_status: 1 } }], as: "seller" } },
    { $match: { "seller.verification_status": "verified" } },
    { $sort: sort },
    { $skip: s.page * PAGE },
    { $limit: PAGE + 1 }, // one extra row tells us if there is a next page
  ]);
  res.json({ items: rows.slice(0, PAGE).map(toCard), hasMore: rows.length > PAGE });
}));

// ---------- One listing ----------
listingsRouter.get("/:id", optionalAuth, wrap(async (req, res) => {
  const id = objectId.parse(req.params["id"]);
  const l = await Listing.findById(id).lean();
  const seller = l ? await User.findById(l.seller_id).lean() : null;
  const a = req.auth;
  const mine = !!a && !!l && a.id === String(l.seller_id);
  const sellerOk = seller?.verification_status === "verified";
  // Deleted items are gone for everyone except admins. Hidden / unverified-seller items only show to their owner and admins.
  if (!l || !seller || (l.deleted_at && !a?.isAdmin) || (!(mine || a?.isAdmin) && (l.hidden || !sellerOk))) throw new HttpError(404, "This item isn't available");

  const viewerVerified = a?.profile.verification_status === "verified" && !a.profile.banned;
  const sameCampus = viewerVerified && a!.profile.university === l.university;
  const canContact = !mine && viewerVerified && sameCampus && sellerOk && l.status !== "sold";
  const saved = a ? !!(await Saved.exists({ user_id: a.id, listing_id: id })) : false;

  const { seller_id: _s, deleted_at: _d, images, ...rest } = ser(l)! as ReturnType<typeof ser> & { seller_id: unknown; deleted_at: unknown; images: string[] };
  res.json({
    ...rest,
    images: images.map((p) => ({ path: p, url: fileUrl(p) })),
    // Seller details are only shown to verified members. The phone number only to same-campus verified buyers.
    seller: viewerVerified || mine ? { full_name: seller.full_name, department: seller.department, university: seller.university, member_role: seller.member_role, verified: sellerOk } : { verified: sellerOk },
    phone: canContact ? seller.phone || null : null,
    mine, saved, viewerVerified, sameCampus,
  });
}));

// ---------- Create / edit ----------
const bool = z.enum(["true", "false"]).transform((v) => v === "true");
const bodySchema = z.object({
  title: z.string().trim().min(2).max(100),
  description: z.string().max(2000).default(""),
  category: z.enum(CATEGORIES),
  condition: z.enum(CONDITIONS),
  department: z.string().max(60).default(""),
  price: z.coerce.number().int().min(0).max(10_000_000),
  negotiable: bool.prefault("false"),
  pickup_spot: z.string().trim().min(1, "Choose a pickup spot").max(80),
  allow_cross_campus: bool.prefault("false"),
  order: z.string().default("[]"), // final photo order: saved photo ids and "new:0", "new:1"... (first = cover)
});

async function saveListing(req: import("express").Request, existingId?: string) {
  const a = req.auth!;
  const files = (req.files as Express.Multer.File[] | undefined) ?? [];

  let current: string[] = [];
  if (existingId) {
    const old = await Listing.findById(existingId).select("seller_id images deleted_at").lean();
    if (!old || String(old.seller_id) !== a.id || old.deleted_at) throw new HttpError(404, "Listing not found");
    current = old.images;
  }
  const b = bodySchema.parse(req.body);
  const uni = await activeUniversity(a.profile.university);
  if (b.department && uni.departments.length && !uni.departments.includes(b.department)) throw new HttpError(400, "Unknown department");
  let order: string[];
  try { order = z.array(z.string()).parse(JSON.parse(b.order)); } catch { throw new HttpError(400, "Bad photo list"); }
  if (new Set(order).size !== order.length) throw new HttpError(400, "Bad photo list");
  if (order.length < 1) throw new HttpError(400, "Add at least 1 photo");
  if (order.length > 5) throw new HttpError(400, "Up to 5 photos only");
  // every token is either a photo this listing really has, or one of the uploaded files; every upload must be used
  const newIdx = order.filter((t) => t.startsWith("new:")).map((t) => Number(t.slice(4)));
  if (newIdx.length !== files.length || newIdx.some((i) => !Number.isInteger(i) || i < 0 || i >= files.length)) throw new HttpError(400, "Bad photo list");
  if (order.some((t) => !t.startsWith("new:") && !current.includes(t))) throw new HttpError(400, "Bad photo list");
  const keep = order.filter((t) => !t.startsWith("new:"));

  const cleaned = await prepareImages(files); // every file is checked BEFORE anything is stored
  const uploaded: string[] = [];
  try {
    for (const buf of cleaned) uploaded.push(await storeImage(LISTING_BUCKET, a.id, buf));
    const row = {
      title: b.title, description: b.description, category: b.category, condition: b.condition, department: b.department,
      price: b.price, negotiable: b.negotiable, pickup_spot: b.pickup_spot, allow_cross_campus: b.allow_cross_campus,
      images: order.map((t) => (t.startsWith("new:") ? uploaded[Number(t.slice(4))]! : t)),
    };
    if (existingId) {
      await Listing.updateOne({ _id: existingId, seller_id: a.id }, row);
      await removeFiles(LISTING_BUCKET, current.filter((p) => !keep.includes(p)));
      return existingId;
    }
    const created = await Listing.create({ ...row, seller_id: a.id, university: a.profile.university });
    return String(created._id);
  } catch (e) {
    await removeFiles(LISTING_BUCKET, uploaded); // don't leave orphan photos behind
    throw e;
  }
}

listingsRouter.post("/", requireAuth, requireVerified, perUser(30, DAY), upload.array("images", 5), wrap(async (req, res) => {
  res.status(201).json({ id: await saveListing(req) });
}));
listingsRouter.put("/:id", requireAuth, requireVerified, upload.array("images", 5), wrap(async (req, res) => {
  res.json({ id: await saveListing(req, objectId.parse(req.params["id"])) });
}));

listingsRouter.patch("/:id/status", requireAuth, wrap(async (req, res) => {
  const id = objectId.parse(req.params["id"]);
  const { status } = z.object({ status: z.enum(["available", "reserved", "sold"]) }).parse(req.body);
  const r = await Listing.updateOne({ _id: id, seller_id: req.auth!.id, deleted_at: null }, { status });
  if (!r.matchedCount) throw new HttpError(404, "Listing not found");
  res.json({ ok: true });
}));

// "Delete" keeps the row (so reports about it still make sense) but removes the photos.
export async function softDeleteListing(id: string, sellerId?: string) {
  const l = await Listing.findOne({ _id: id, deleted_at: null, ...(sellerId && { seller_id: sellerId }) }).select("images").lean();
  if (!l) return false;
  await Listing.updateOne({ _id: id }, { deleted_at: new Date(), images: [] });
  await removeFiles(LISTING_BUCKET, l.images);
  return true;
}
listingsRouter.delete("/:id", requireAuth, wrap(async (req, res) => {
  const ok = await softDeleteListing(objectId.parse(req.params["id"]), req.auth!.id);
  if (!ok) throw new HttpError(404, "Listing not found");
  res.json({ ok: true });
}));

// ---------- Report ----------
const REASONS = ["Fake or scam", "Prohibited item", "Wrong price / info", "Already sold", "Other"];
listingsRouter.post("/:id/report", requireAuth, perUser(20, HOUR), wrap(async (req, res) => {
  const id = objectId.parse(req.params["id"]);
  const b = z.object({ reason: z.enum(REASONS as [string, ...string[]]), details: z.string().max(1000).default("") }).parse(req.body);
  const l = await Listing.findById(id).select("title seller_id").lean();
  if (!l) throw new HttpError(404, "Listing not found");
  if (String(l.seller_id) === req.auth!.id) throw new HttpError(400, "You can't report your own item");
  if (await Report.exists({ listing_id: id, reporter_id: req.auth!.id, status: "open" })) throw new HttpError(409, "You already reported this item");
  await Report.create({ listing_id: id, listing_title: l.title, reporter_id: req.auth!.id, ...b });
  res.status(201).json({ ok: true });
}));

// ---------- Cross-campus purchase request (admin brokers the deal) ----------
listingsRouter.post("/:id/request", requireAuth, requireVerified, perUser(20, HOUR), wrap(async (req, res) => {
  const id = objectId.parse(req.params["id"]);
  const b = z.object({ message: z.string().max(500).default(""), offered_price: z.coerce.number().int().min(0).max(10_000_000).optional() }).parse(req.body);
  const l = await Listing.findById(id).select("university status hidden deleted_at allow_cross_campus").lean();
  if (!l || l.hidden || l.deleted_at || l.status === "sold") throw new HttpError(400, "Listing unavailable");
  if (l.university === req.auth!.profile.university) throw new HttpError(400, "Same campus: contact the seller directly");
  if (!l.allow_cross_campus) throw new HttpError(400, "The seller only sells on their own campus");
  if (await CrossCampusRequest.exists({ listing_id: id, buyer_id: req.auth!.id, status: { $in: ["new", "contacting", "agreed"] } })) throw new HttpError(409, "You already sent a request for this item");
  await CrossCampusRequest.create({ listing_id: id, buyer_id: req.auth!.id, ...b });
  res.status(201).json({ ok: true });
}));
