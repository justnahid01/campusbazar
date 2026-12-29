import sharp from "sharp";
import mongoose from "mongoose";
import { Readable } from "node:stream";
import { HttpError } from "./http.js";
import { bucket, ID_BUCKET } from "../config/db.js";
import { User, VerificationRequest } from "../models/index.js";

const OK_FORMATS = ["jpeg", "png", "webp", "heif", "gif"]; // no SVG: only real photos

/**
 * Re-encodes an uploaded picture as a small JPEG. This also REMOVES hidden metadata
 * such as the GPS location of where the photo was taken.
 */
export async function cleanImage(buf: Buffer, maxSide = 1280): Promise<Buffer> {
  try {
    const meta = await sharp(buf, { limitInputPixels: 60_000_000 }).metadata();
    if (!meta.format || !OK_FORMATS.includes(meta.format)) throw new Error("format");
    return await sharp(buf, { limitInputPixels: 60_000_000 }).rotate().resize(maxSide, maxSide, { fit: "inside", withoutEnlargement: true }).jpeg({ quality: 78 }).toBuffer();
  } catch {
    throw new HttpError(400, "One of the files is not a valid photo (use JPG, PNG or WebP)");
  }
}

/** Check + clean ALL files first, so a bad file never leaves earlier ones behind in the database. */
export const prepareImages = (files: Express.Multer.File[], maxSide = 1280) => Promise.all(files.map((f) => cleanImage(f.buffer, maxSide)));

/** Saves a picture inside MongoDB (GridFS) and returns its id as text. */
export async function storeImage(bucketName: string, ownerId: string, data: Buffer): Promise<string> {
  const stream = bucket(bucketName).openUploadStream("photo.jpg", { metadata: { owner: ownerId, contentType: "image/jpeg" } });
  await new Promise<void>((resolve, reject) => { Readable.from(data).pipe(stream).on("finish", () => resolve()).on("error", reject); });
  return String(stream.id);
}

export async function removeFiles(bucketName: string, ids: string[]) {
  for (const id of ids) {
    if (!/^[a-f\d]{24}$/i.test(id)) continue;
    await bucket(bucketName).delete(new mongoose.Types.ObjectId(id)).catch(() => {});
  }
}

/** Deletes an ID card photo, but only if nobody (a profile or an open request) still needs it. */
export async function dropIdPhoto(fileId: unknown) {
  if (!fileId) return;
  const [a, b] = await Promise.all([
    User.exists({ id_card_file: fileId }),
    VerificationRequest.exists({ id_card_file: fileId, status: "pending" }),
  ]);
  if (!a && !b) await removeFiles(ID_BUCKET, [String(fileId)]);
}

export const fileUrl = (id: string) => `/api/files/${id}`;
