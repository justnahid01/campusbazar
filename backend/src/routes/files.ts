import { Router } from "express";
import mongoose from "mongoose";
import { bucket, LISTING_BUCKET } from "../config/db.js";
import { HttpError, objectId, wrap } from "../lib/http.js";

export const filesRouter = Router();

// Public: item photos only (ID cards are NOT served here). A photo's id never changes, so browsers may cache it for a year.
filesRouter.get("/:id", wrap(async (req, res) => {
  const id = new mongoose.Types.ObjectId(objectId.parse(req.params["id"]));
  const found = await bucket(LISTING_BUCKET).find({ _id: id }).limit(1).toArray();
  if (!found.length) throw new HttpError(404, "Photo not found");
  res.set({ "Content-Type": "image/jpeg", "Cache-Control": "public, max-age=31536000, immutable" });
  bucket(LISTING_BUCKET).openDownloadStream(id).on("error", () => res.end()).pipe(res);
}));
