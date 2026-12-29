import "dotenv/config";

function need(name: string): string {
  const v = process.env[name];
  if (!v) {
    console.error(`\n❌ Missing ${name} in backend/.env  (copy backend/.env.example to backend/.env and fill it in)\n`);
    process.exit(1);
  }
  return v;
}

const jwtSecret = need("JWT_SECRET");
if (jwtSecret.length < 32) { console.error("\n❌ JWT_SECRET must be at least 32 characters long (see backend/.env.example)\n"); process.exit(1); }

export const env = {
  port: Number(process.env["PORT"] ?? 4000),
  frontendUrl: (process.env["FRONTEND_URL"] ?? "http://localhost:5173").replace(/\/+$/, ""),
  mongoUri: need("MONGODB_URI"),
  jwtSecret,
  ownerEmail: need("OWNER_EMAIL").trim().toLowerCase(),
  smtp: process.env["SMTP_HOST"]
    ? { host: process.env["SMTP_HOST"], port: Number(process.env["SMTP_PORT"] ?? 587), user: process.env["SMTP_USER"] ?? "", pass: process.env["SMTP_PASS"] ?? "" }
    : null,
  mailFrom: process.env["MAIL_FROM"] ?? "CampusBazar <no-reply@localhost>",
};
