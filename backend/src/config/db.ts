import mongoose from "mongoose";
import { GridFSBucket } from "mongodb";
import { env } from "./env.js";
import { University } from "../models/index.js";
import { DEFAULT_PICKUP_SPOTS, DEFAULT_UNIVERSITY } from "../lib/campus.js";
import { Listing } from "../models/index.js";

export async function connectDb() {
  mongoose.set("strictQuery", true);
  await mongoose.connect(env.mongoUri, { serverSelectionTimeoutMS: 8000 });
  // make sure the unique / TTL indexes exist
  await mongoose.connection.syncIndexes();
  // first start: create JUST so the site is usable straight away (the owner can add more in Admin -> Universities)
  if ((await University.countDocuments()) === 0) await University.create(DEFAULT_UNIVERSITY);
  // upgrades from older versions
  await University.updateOne({ code: "JUST", pickup_spots: { $size: 0 } }, { pickup_spots: DEFAULT_PICKUP_SPOTS });
  await Listing.updateMany({ category: "bicycles" }, { category: "vehicle" });
}

/** Photos live INSIDE MongoDB (GridFS), so there is no other service to set up. */
export const LISTING_BUCKET = "listing_images"; // public item photos
export const ID_BUCKET = "id_cards"; // private: only admins can open these

export const bucket = (name: string) => new GridFSBucket(mongoose.connection.db!, { bucketName: name });
