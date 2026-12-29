export const CATEGORIES = [
  { slug: "books", name: "Academic Books & Notes", emoji: "📚" },
  { slug: "electronics", name: "Electronics", emoji: "💻" },
  { slug: "vehicle", name: "Vehicle", emoji: "🚲" },
  { slug: "furniture", name: "Furniture", emoji: "🪑" },
  { slug: "essentials", name: "Daily Essentials", emoji: "🧺" },
  { slug: "clothes", name: "Clothes", emoji: "👕" },
  { slug: "sports", name: "Sports", emoji: "⚽" },
  { slug: "shoes", name: "Shoes", emoji: "👟" },
  { slug: "food", name: "Food", emoji: "🍱" },
  { slug: "courses", name: "Courses", emoji: "🎓" },
  { slug: "services", name: "Services", emoji: "🛠️" },
  { slug: "subscriptions", name: "Subscriptions", emoji: "🔁" },
  { slug: "others", name: "Others", emoji: "📦" },
] as const;
export const CONDITIONS = [
  { value: "new", label: "New" }, { value: "like_new", label: "Like new" },
  { value: "good", label: "Good" }, { value: "fair", label: "Fair" },
];
export const categoryName = (s: string) => CATEGORIES.find((c) => c.slug === s)?.name ?? s;
export const conditionLabel = (v: string) => CONDITIONS.find((c) => c.value === v)?.label ?? v;
export const formatTaka = (n: number) => (n === 0 ? "FREE" : "৳" + n.toLocaleString("en-IN"));
/** 01XXXXXXXXX -> 8801XXXXXXXXX for WhatsApp */
export function waNumber(phone: string) {
  const d = phone.replace(/\D/g, "");
  return d.startsWith("880") ? d : d.startsWith("0") ? "88" + d : d;
}
