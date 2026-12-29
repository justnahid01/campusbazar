import { Router } from "express";
import multer from "multer";
import { z } from "zod";
import { ID_BUCKET } from "../config/db.js";
import { requireAuth } from "../middleware/auth.js";
import { HttpError, wrap } from "../lib/http.js";
import { dropIdPhoto, prepareImages, removeFiles, storeImage } from "../lib/images.js";
import { HOUR, perUser } from "../lib/limits.js";
import { normalizePhone } from "../lib/campus.js";
import { activeUniversity } from "../lib/universities.js";
import { EmailCode, User, VerificationRequest, ser } from "../models/index.js";
import { createHash, randomInt, timingSafeEqual } from "node:crypto";
import { sendMail } from "../lib/mail.js";
import { emailMatches } from "../lib/universities.js";

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 8 * 1024 * 1024, files: 1 } });
export const meRouter = Router();
meRouter.use(requireAuth);

// Who am I?
meRouter.get("/", wrap(async (req, res) => {
  const a = req.auth!;
  const requests = await VerificationRequest.find({ user_id: a.id })
    .select("kind full_name phone department session semester status admin_note created_at").sort({ created_at: -1 }).limit(5).lean();
  const { id_card_file, ...profile } = a.profile; // never send storage ids to the browser
  res.json({ profile: { ...profile, has_id_card: !!id_card_file }, email: a.email, isAdmin: a.isAdmin, isOwner: a.isOwner, requests: requests.map((r) => ser(r)) });
}));

const verifySchema = z.object({
  full_name: z.string().trim().min(2).max(80),
  phone: z.string().trim(),
  department: z.string().trim().min(1).max(60),
  session: z.string().trim().min(1).max(30),
  semester: z.string().trim().min(1).max(40),
  member_role: z.enum(["student", "teacher", "staff"]),
  consent: z.enum(["true", "false"]),
});

/**
 * Submit (or re-submit) details + ID photo.
 *  - Not verified yet: details are saved on the profile and the status becomes "pending".
 *  - Already verified: the profile is NOT touched. The new details wait inside the request and
 *    are copied onto the profile only when an admin approves. If rejected, nothing changes.
 */
meRouter.post("/verification", perUser(10, HOUR), upload.single("id_card"), wrap(async (req, res) => {
  const a = req.auth!;
  const p = a.profile;
  if (p.banned) throw new HttpError(403, "This account can't be verified. Contact the admins.");
  const f = verifySchema.parse(req.body);
  const phone = normalizePhone(f.phone);
  if (!phone) throw new HttpError(400, "Enter a valid mobile number (01XXXXXXXXX)");
  if (f.consent !== "true" && !p.consent_accepted_at) throw new HttpError(400, "Please accept the phone sharing consent");
  const uni = await activeUniversity(p.university);
  if (uni.departments.length && !uni.departments.includes(f.department)) throw new HttpError(400, "Choose your department from the list");
  if (!req.file && !p.id_card_file) throw new HttpError(400, "Please upload a photo of your ID card");

  const isUpdate = p.verification_status === "verified";
  const now = new Date();

  // 1. check + store the new photo (if any) before touching anything else
  let newFile: string | null = null;
  if (req.file) { const [buf] = await prepareImages([req.file], 1600); newFile = await storeImage(ID_BUCKET, a.id, buf!); }
  const idFile = (newFile ?? p.id_card_file)!;

  try {
    // 2. close older open requests
    const old = await VerificationRequest.find({ user_id: a.id, status: "pending" }).select("id_card_file").lean();
    if (old.length) await VerificationRequest.updateMany({ _id: { $in: old.map((o) => o._id) } }, { status: "rejected", admin_note: "Superseded by a newer submission", reviewed_at: now });

    // 3. new request (keeps the CURRENT approved values so admins can see what changed)
    await VerificationRequest.create({
      user_id: a.id, kind: isUpdate ? "profile_update" : "initial", university: p.university, full_name: f.full_name, phone,
      department: f.department, session: f.session, semester: f.semester, member_role: f.member_role, id_card_file: idFile,
      prev_full_name: p.full_name, prev_phone: p.phone, prev_department: p.department, prev_session: p.session, prev_semester: p.semester,
    });

    // 4. profile
    if (isUpdate) {
      if (!p.consent_accepted_at) await User.updateOne({ _id: a.id }, { consent_accepted_at: now });
    } else {
      await User.updateOne({ _id: a.id }, {
        full_name: f.full_name, phone, university: p.university, department: f.department, session: f.session, semester: f.semester,
        member_role: f.member_role, id_card_file: idFile, verification_status: "pending", review_note: null,
        consent_accepted_at: p.consent_accepted_at ?? now,
      });
    }
    for (const o of old) await dropIdPhoto(o.id_card_file);
  } catch (e) {
    if (newFile) await removeFiles(ID_BUCKET, [newFile]);
    throw e;
  }
  res.json({ ok: true });
}));

// ---------- Verify with a university email (no admin needed) ----------
const codeHash = (userId: string, code: string) => createHash("sha256").update(`${userId}:${code}`).digest("hex");
const CODE_MINUTES = 10, MAX_TRIES = 5, RESEND_SECONDS = 60;

meRouter.post("/student-email/send", perUser(8, HOUR), wrap(async (req, res) => {
  const a = req.auth!, p = a.profile;
  if (p.banned) throw new HttpError(403, "This account can't be verified. Contact the admins.");
  if (p.verification_status === "verified") throw new HttpError(400, "You are already verified");
  const b = z.object({
    email: z.string().trim().toLowerCase().email("Enter a valid email"),
    department: z.string().trim().min(1, "Choose your department").max(60),
    session: z.string().trim().max(30).default(""), semester: z.string().trim().max(40).default(""),
    member_role: z.enum(["student", "teacher", "staff"]),
  }).parse(req.body);
  const uni = await activeUniversity(p.university);
  if (!uni.email_domains.length) throw new HttpError(400, "Email verification isn't set up for your university yet. Please use the ID card option.");
  if (!emailMatches(b.email, uni.email_domains)) throw new HttpError(400, `This isn't a ${uni.code} email. Use your university email (ends with ${uni.email_domains.map((d) => "@" + d).join(" or ")}).`);
  if (uni.departments.length && !uni.departments.includes(b.department)) throw new HttpError(400, "Choose your department from the list");
  if (await User.exists({ student_email: b.email, _id: { $ne: a.id } })) throw new HttpError(409, "This university email is already used by another account");

  const last = await EmailCode.findOne({ user_id: a.id }).select("created_at").lean();
  if (last && Date.now() - new Date(last.created_at).getTime() < RESEND_SECONDS * 1000) throw new HttpError(429, `Please wait a minute before asking for another code`);

  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  await EmailCode.findOneAndUpdate({ user_id: a.id }, {
    email: b.email, code_hash: codeHash(a.id, code), attempts: 0, department: b.department, session: b.session, semester: b.semester,
    member_role: b.member_role, expires_at: new Date(Date.now() + CODE_MINUTES * 60_000), created_at: new Date(),
  }, { upsert: true, setDefaultsOnInsert: true });
  await sendMail(b.email, "Your CampusBazar verification code", `Your code is: ${code}\n\nIt works for ${CODE_MINUTES} minutes. If you didn't ask for it, ignore this email.`);
  res.json({ ok: true, email: b.email });
}));

meRouter.post("/student-email/verify", perUser(30, HOUR), wrap(async (req, res) => {
  const a = req.auth!, p = a.profile;
  if (p.banned) throw new HttpError(403, "This account can't be verified. Contact the admins.");
  const { code } = z.object({ code: z.string().trim().regex(/^\d{6}$/, "The code has 6 digits") }).parse(req.body);
  const rec = await EmailCode.findOne({ user_id: a.id });
  if (!rec || rec.expires_at.getTime() < Date.now()) throw new HttpError(400, "This code has expired. Ask for a new one.");
  if (rec.attempts >= MAX_TRIES) { await EmailCode.deleteOne({ _id: rec._id }); throw new HttpError(400, "Too many wrong tries. Ask for a new code."); }
  const good = timingSafeEqual(Buffer.from(rec.code_hash), Buffer.from(codeHash(a.id, code)));
  if (!good) { await EmailCode.updateOne({ _id: rec._id }, { $inc: { attempts: 1 } }); throw new HttpError(400, "Wrong code"); }

  const uni = await activeUniversity(p.university);
  if (!emailMatches(rec.email, uni.email_domains)) throw new HttpError(400, "This email doesn't match your university");
  // A pending ID-card request is no longer needed
  const open = await VerificationRequest.find({ user_id: a.id, status: "pending" }).select("id_card_file").lean();
  await User.updateOne({ _id: a.id }, { // unique index: a second account can't claim the same email (409)
    student_email: rec.email, department: rec.department, session: rec.session, semester: rec.semester, member_role: rec.member_role,
    verification_status: "verified", ever_verified: true, review_note: null,
  });
  await EmailCode.deleteOne({ _id: rec._id });
  if (open.length) {
    await VerificationRequest.updateMany({ _id: { $in: open.map((o) => o._id) } }, { status: "rejected", admin_note: "Verified by university email", reviewed_at: new Date() });
    for (const o of open) await dropIdPhoto(o.id_card_file);
  }
  res.json({ ok: true });
}));
