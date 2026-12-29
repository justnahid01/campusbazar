import nodemailer from "nodemailer";
import { env } from "../config/env.js";

const transport = env.smtp ? nodemailer.createTransport({ host: env.smtp.host, port: env.smtp.port, auth: env.smtp.user ? { user: env.smtp.user, pass: env.smtp.pass } : undefined }) : null;

/** Sends an email. With no SMTP settings it prints the message in the backend terminal instead (good for testing). */
export async function sendMail(to: string, subject: string, text: string) {
  if (!transport) {
    console.log(`\n📧 (no SMTP set up, so this email is shown here instead of being sent)\n   To: ${to}\n   Subject: ${subject}\n   ${text.replace(/\n/g, "\n   ")}\n`);
    return;
  }
  await transport.sendMail({ from: env.mailFrom, to, subject, text });
}
