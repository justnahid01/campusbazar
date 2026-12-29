export const CATEGORIES = ["books", "electronics", "vehicle", "furniture", "essentials", "clothes", "sports", "shoes", "food", "courses", "services", "subscriptions", "others"] as const;
export const CONDITIONS = ["new", "like_new", "good", "fair"] as const;
export const DEPARTMENTS = ["CSE", "EEE", "PME", "ChE", "IPE", "BME", "TE", "BMB", "GEBT", "MB", "Pharmacy", "FMB", "NFT", "AQC", "ESDM", "Physics", "Chemistry", "Mathematics", "English", "Accounting", "Management", "Marketing", "Finance", "Physical Education"];
/** Seed data: the first university, created automatically when the database has none. */
export const DEFAULT_PICKUP_SPOTS = ["শহীদ মসিয়ূর রহমান হল", "মুন্সী মেহেরুল্লাহ হল", "শেখ হাসিনা হল", "তাপসী রাবেয়া হল", "সেন্ট্রাল লাইব্রেরি", "ক্যাফেটেরিয়া", "টিএসসি", "প্রধান ফটক", "চৌগাছা মোড়"];
export const DEFAULT_UNIVERSITY = { code: "JUST", name: "Jashore University of Science and Technology", email_domains: ["just.edu.bd"], departments: DEPARTMENTS, pickup_spots: DEFAULT_PICKUP_SPOTS };

/** Accepts 01XXXXXXXXX or +8801XXXXXXXXX, returns 01XXXXXXXXX or null */
export function normalizePhone(input: string): string | null {
  let d = input.replace(/\D/g, "");
  if (d.startsWith("880")) d = "0" + d.slice(3);
  return /^01\d{9}$/.test(d) ? d : null;
}
