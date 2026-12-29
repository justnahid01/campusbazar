import { HttpError } from "./http.js";
import { University } from "../models/index.js";

/** The university must exist and be switched on. */
export async function activeUniversity(code: string) {
  const u = await University.findOne({ code: String(code).toUpperCase(), active: true }).lean();
  if (!u) throw new HttpError(400, "Choose your university from the list");
  return u;
}

/** "name@cse.just.edu.bd" matches the domain "just.edu.bd" (the domain itself or any sub-domain of it). */
export function emailMatches(email: string, domains: string[]): boolean {
  const host = email.toLowerCase().split("@")[1] ?? "";
  return domains.some((d) => host === d || host.endsWith("." + d));
}
