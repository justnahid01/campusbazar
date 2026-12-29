// Creates (or repairs) the owner account: the main admin. Run once:  npm run create-owner
import readline from "node:readline";
import bcrypt from "bcryptjs";
import mongoose from "mongoose";
import { env } from "../config/env.js";
import { connectDb } from "../config/db.js";
import { User } from "../models/index.js";
import { DEFAULT_UNIVERSITY, normalizePhone } from "../lib/campus.js";

const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
let muted = false;
const origWrite = (rl as unknown as { _writeToOutput: (s: string) => void })._writeToOutput.bind(rl);
(rl as unknown as { _writeToOutput: (s: string) => void })._writeToOutput = (s) => { if (!muted) origWrite(s); else if (s.includes("\n")) origWrite("\n"); };
const ask = (q: string, hidden = false) => new Promise<string>((r) => { process.stdout.write(q); muted = hidden; rl.question("", (a) => { muted = false; r(a.trim()); }); });

console.log(`\nCreating the owner account for ${env.ownerEmail}\n`);
const name = await ask("Your full name: ");
const phone = normalizePhone(await ask("Your mobile number (01XXXXXXXXX): "));
if (!name || !phone) { console.error("\n❌ Name and a valid mobile number are needed."); process.exit(1); }
const pw = await ask("Choose a password (min 8 characters): ", true);
const pw2 = await ask("Type the password again: ", true);
if (pw.length < 8 || pw !== pw2) { console.error("\n❌ Passwords must match and be at least 8 characters."); process.exit(1); }

await connectDb();
await User.updateOne({ email: env.ownerEmail }, {
  $set: { password_hash: await bcrypt.hash(pw, 11), is_admin: true, full_name: name, phone, university: DEFAULT_UNIVERSITY.code, department: "Admin", session: "-", semester: "-",
    verification_status: "verified", ever_verified: true, banned: false, consent_accepted_at: new Date() },
  $inc: { token_version: 1 },
}, { upsert: true });
console.log(`\n✅ Owner account ready. Sign in on the website with ${env.ownerEmail}\n`);
rl.close();
await mongoose.disconnect();
