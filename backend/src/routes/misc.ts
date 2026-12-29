import { Router } from "express";
import { objectId, wrap, HttpError } from "../lib/http.js";
import { optionalAuth, requireAuth } from "../middleware/auth.js";
import { Ad, Listing, Notice, Saved, University, User, ser } from "../models/index.js";
import { toCard } from "./listings.js";

export const miscRouter = Router();

// Homepage notices + ads (public)
miscRouter.get("/public/home", optionalAuth, wrap(async (req, res) => {
  const today = new Date().toISOString().slice(0, 10);
  const notices = await Notice.find({ active: true }).sort({ created_at: -1 }).limit(3).select("message").lean();
  const ads = await Ad.find({ active: true, starts_on: { $lte: today } }).sort({ created_at: -1 }).lean();
  const uni = req.auth?.profile.university;
  const shown = ads.filter((a) => (!a.ends_on || a.ends_on >= today) && (a.target_universities.length === 0 || (uni && a.target_universities.includes(uni))))
    .slice(0, 2).map((a) => ({ id: String(a._id), advertiser: a.advertiser, headline: a.headline, body: a.body, link_url: a.link_url, image_url: a.image_url }));
  res.json({ notices: notices.map((n) => ser(n)), ads: shown });
}));

// Universities that people can sign up under (public: needed on the sign-up page and the home filter)
miscRouter.get("/universities", wrap(async (_req, res) => {
  const rows = await University.find({ active: true }).sort({ name: 1 }).select("code name email_domains departments pickup_spots").lean();
  res.json({ items: rows.map((u) => ({ code: u.code, name: u.name, email_domains: u.email_domains, departments: u.departments, pickup_spots: u.pickup_spots })) });
}));

// Saved items (items that were deleted/hidden, or whose seller is no longer verified, are left out)
miscRouter.get("/saved", requireAuth, wrap(async (req, res) => {
  const saved = await Saved.find({ user_id: req.auth!.id }).sort({ created_at: -1 }).limit(200).lean();
  const ls = await Listing.find({ _id: { $in: saved.map((s) => s.listing_id) }, hidden: false, deleted_at: null }).lean();
  const ok = new Set((await User.find({ _id: { $in: ls.map((l) => l.seller_id) }, verification_status: "verified" }).select("_id").lean()).map((u) => String(u._id)));
  const byId = new Map(ls.filter((l) => ok.has(String(l.seller_id))).map((l) => [String(l._id), l]));
  res.json({ items: saved.map((s) => byId.get(String(s.listing_id))).filter((l): l is NonNullable<typeof l> => !!l).map(toCard) });
}));
miscRouter.put("/saved/:id", requireAuth, wrap(async (req, res) => {
  const id = objectId.parse(req.params["id"]);
  if (!(await Listing.exists({ _id: id }))) throw new HttpError(404, "Listing not found");
  await Saved.updateOne({ user_id: req.auth!.id, listing_id: id }, { $setOnInsert: { user_id: req.auth!.id, listing_id: id } }, { upsert: true });
  res.json({ ok: true });
}));
miscRouter.delete("/saved/:id", requireAuth, wrap(async (req, res) => {
  await Saved.deleteOne({ user_id: req.auth!.id, listing_id: objectId.parse(req.params["id"]) });
  res.json({ ok: true });
}));

// My own listings
miscRouter.get("/my-listings", requireAuth, wrap(async (req, res) => {
  const rows = await Listing.find({ seller_id: req.auth!.id, deleted_at: null }).sort({ created_at: -1 }).select("title price status hidden created_at").lean();
  res.json({ items: rows.map((r) => ser(r)) });
}));
