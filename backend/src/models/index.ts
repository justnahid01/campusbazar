import mongoose, { Schema, type InferSchemaType, type Types } from "mongoose";

const oid = Schema.Types.ObjectId;
const ts = { timestamps: { createdAt: "created_at", updatedAt: "updated_at" } } as const;
const tsCreated = { timestamps: { createdAt: "created_at", updatedAt: false } } as const;

export const MEMBER_ROLES = ["student", "teacher", "staff"] as const;
export const VERIFICATION = ["unverified", "pending", "verified", "rejected"] as const;

// Field names are snake_case on purpose: they match what the website already expects.
const userSchema = new Schema({
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  password_hash: { type: String, required: true },
  token_version: { type: Number, default: 0 }, // bump to log a user out everywhere (password change/reset)
  is_admin: { type: Boolean, default: false },
  full_name: { type: String, default: "" },
  phone: { type: String, default: "" },
  university: { type: String, default: "" },
  department: { type: String, default: "" },
  session: { type: String, default: "" },
  semester: { type: String, default: "" },
  member_role: { type: String, enum: MEMBER_ROLES, default: "student" },
  id_card_file: { type: oid, default: null },
  verification_status: { type: String, enum: VERIFICATION, default: "unverified" },
  ever_verified: { type: Boolean, default: false },
  consent_accepted_at: { type: Date, default: null },
  review_note: { type: String, default: null },
  banned: { type: Boolean, default: false },
  student_email: { type: String, default: null, lowercase: true, trim: true }, // verified university email (one account per email)
}, ts);
userSchema.index({ student_email: 1 }, { unique: true, partialFilterExpression: { student_email: { $type: "string" } } });
export const User = mongoose.model("User", userSchema);

const verificationSchema = new Schema({
  user_id: { type: oid, ref: "User", required: true, index: true },
  kind: { type: String, enum: ["initial", "profile_update"], required: true },
  university: String, full_name: String, phone: String, department: String, session: String, semester: String,
  member_role: { type: String, enum: MEMBER_ROLES },
  id_card_file: { type: oid, required: true },
  prev_full_name: String, prev_phone: String, prev_department: String, prev_session: String, prev_semester: String,
  status: { type: String, enum: ["pending", "approved", "rejected"], default: "pending" },
  admin_note: String,
  reviewed_by: { type: oid, default: null },
  reviewed_at: Date,
}, tsCreated);
verificationSchema.index({ status: 1, created_at: 1 });
export const VerificationRequest = mongoose.model("VerificationRequest", verificationSchema);

const listingSchema = new Schema({
  seller_id: { type: oid, ref: "User", required: true, index: true },
  university: { type: String, default: "" },
  title: { type: String, required: true },
  description: { type: String, default: "" },
  category: { type: String, required: true },
  condition: { type: String, default: "good" },
  department: { type: String, default: "" }, // "" means "all departments"
  price: { type: Number, required: true, min: 0, max: 10_000_000 },
  negotiable: { type: Boolean, default: false },
  pickup_spot: { type: String, default: "" },
  images: { type: [String], default: [] }, // GridFS file ids
  status: { type: String, enum: ["available", "reserved", "sold"], default: "available" },
  allow_cross_campus: { type: Boolean, default: true },
  hidden: { type: Boolean, default: false }, // hidden by an admin
  deleted_at: { type: Date, default: null }, // "deleted" by the seller or an admin (row kept so reports make sense)
}, ts);
listingSchema.index({ created_at: -1 });
export const Listing = mongoose.model("Listing", listingSchema);

export const Report = mongoose.model("Report", new Schema({
  listing_id: { type: oid, default: null, index: true },
  listing_title: { type: String, default: "" },
  reporter_id: { type: oid, required: true },
  reason: { type: String, required: true },
  details: { type: String, default: "" },
  status: { type: String, enum: ["open", "resolved", "dismissed"], default: "open" },
}, tsCreated));

const ccrSchema = new Schema({
  listing_id: { type: oid, required: true },
  buyer_id: { type: oid, required: true },
  message: { type: String, default: "" },
  offered_price: { type: Number, default: null },
  status: { type: String, enum: ["new", "contacting", "agreed", "completed", "cancelled"], default: "new" },
  admin_note: String,
}, ts);
// A buyer can have only ONE open request per item
ccrSchema.index({ listing_id: 1, buyer_id: 1 }, { unique: true, partialFilterExpression: { status: { $in: ["new", "contacting", "agreed"] } } });
export const CrossCampusRequest = mongoose.model("CrossCampusRequest", ccrSchema);

const savedSchema = new Schema({ user_id: { type: oid, required: true }, listing_id: { type: oid, required: true } }, tsCreated);
savedSchema.index({ user_id: 1, listing_id: 1 }, { unique: true });
export const Saved = mongoose.model("Saved", savedSchema);

export const Ad = mongoose.model("Ad", new Schema({
  advertiser: { type: String, required: true }, headline: { type: String, required: true }, body: { type: String, default: "" },
  link_url: { type: String, default: null }, image_url: { type: String, default: null },
  target_universities: { type: [String], default: [] },
  starts_on: { type: String, default: () => new Date().toISOString().slice(0, 10) }, // YYYY-MM-DD
  ends_on: { type: String, default: null },
  active: { type: Boolean, default: true },
}, tsCreated));

export const Notice = mongoose.model("Notice", new Schema({ message: { type: String, required: true }, active: { type: Boolean, default: true } }, tsCreated));

const resetSchema = new Schema({ user_id: { type: oid, required: true }, token_hash: { type: String, required: true, index: true }, expires_at: { type: Date, required: true } });
resetSchema.index({ expires_at: 1 }, { expireAfterSeconds: 0 }); // MongoDB deletes expired rows by itself
export const PasswordReset = mongoose.model("PasswordReset", resetSchema);

// Universities (only the owner adds them). `code` is the short key stored on users and listings, e.g. "JUST".
export const University = mongoose.model("University", new Schema({
  code: { type: String, required: true, unique: true, uppercase: true, trim: true },
  name: { type: String, required: true, trim: true },
  email_domains: { type: [String], default: [] }, // e.g. ["just.edu.bd"]
  departments: { type: [String], default: [] },
  pickup_spots: { type: [String], default: [] }, // campus meeting places, set by the owner
  active: { type: Boolean, default: true },
}, ts));

// One pending "verify by student email" code per user
const emailCodeSchema = new Schema({
  user_id: { type: oid, required: true, unique: true },
  email: { type: String, required: true },
  code_hash: { type: String, required: true },
  attempts: { type: Number, default: 0 },
  department: String, session: { type: String, default: "" }, semester: { type: String, default: "" },
  member_role: { type: String, enum: MEMBER_ROLES, default: "student" },
  expires_at: { type: Date, required: true },
}, tsCreated);
emailCodeSchema.index({ expires_at: 1 }, { expireAfterSeconds: 0 });
export const EmailCode = mongoose.model("EmailCode", emailCodeSchema);

export type UserDoc = InferSchemaType<typeof userSchema> & { _id: Types.ObjectId };

/** Plain object for JSON: `_id` becomes `id`, internals are removed. */
export function ser<T extends { _id?: unknown }>(doc: T | null | undefined): (Omit<T, "_id" | "__v" | "password_hash" | "token_version"> & { id: string }) | null {
  if (!doc) return null;
  const { _id, __v: _v, password_hash: _p, token_version: _t, ...rest } = doc as T & { __v?: unknown; password_hash?: unknown; token_version?: unknown };
  return { id: String(_id), ...rest } as never;
}
