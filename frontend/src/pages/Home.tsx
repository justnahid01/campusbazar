import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { BadgeCheck, MapPin, Phone, Plus, Search, ShieldCheck, X } from "lucide-react";
import { api } from "../lib/api";
import { useAuth } from "../lib/auth";
import { CATEGORIES } from "../lib/campus";
import { useUniversities } from "../lib/universities";
import { ListingCard, type CardItem } from "../components/ListingCard";
import { Button, Chip, Empty, Input, LinkButton, Select } from "../components/ui";

type Feed = { items: CardItem[]; hasMore: boolean };
type Home = { notices: { id: string; message: string }[]; ads: { id: string; advertiser: string; headline: string; body: string; link_url: string | null; image_url: string | null }[] };

export function Home() {
  const [sp, setSp] = useSearchParams();
  const { session, me, verified, meLoading } = useAuth();
  const unis = useUniversities();
  const get = (k: string) => sp.get(k) ?? "";
  const [q, setQ] = useState(get("q"));
  const set = (patch: Record<string, string | undefined>) => {
    const n = new URLSearchParams(sp);
    for (const [k, v] of Object.entries(patch)) v ? n.set(k, v) : n.delete(k);
    setSp(n, { replace: true });
  };
  const filtered = ["q", "cat", "dept", "free"].some((k) => sp.get(k));
  // Default = my own university. "ALL" = every university. Visitors who aren't signed in see all until they pick one.
  const uniParam = sp.get("uni");
  const uni = uniParam ?? me?.profile.university ?? "ALL";
  const deptList = unis.find(uni)?.departments ?? [];
  const status = me?.profile.verification_status;

  const feed = useInfiniteQuery({
    queryKey: ["feed", sp.toString(), uni, session?.user.id ?? null],
    enabled: !session || !meLoading,
    initialPageParam: 0,
    queryFn: ({ pageParam }) => {
      const p = new URLSearchParams(sp);
      p.set("page", String(pageParam));
      p.delete("uni");
      if (uni !== "ALL") p.set("uni", uni);
      return api<Feed>(`/listings?${p}`);
    },
    getNextPageParam: (last, all) => (last.hasMore ? all.length : undefined),
  });
  const { data: home } = useQuery({ queryKey: ["home", session?.user.id ?? null], queryFn: () => api<Home>("/public/home") });
  const items = feed.data?.pages.flatMap((p) => p.items) ?? [];

  return (
    <>
      {home?.notices.map((n) => <div key={n.id} className="border-b bg-accent/30 px-4 py-2 text-center text-sm font-medium">📢 {n.message}</div>)}
      {status === "pending" && <div className="border-b bg-secondary px-4 py-2 text-center text-sm">⏳ আপনার আইডি জমা হয়েছে — অ্যাডমিন শীঘ্রই যাচাই করবেন।</div>}
      {status === "rejected" && <div className="border-b bg-destructive/10 px-4 py-2 text-center text-sm">❌ আপনার আইডি অনুমোদন হয়নি{me?.profile.review_note ? `: ${me.profile.review_note}` : ""}। <Link to="/profile" className="font-semibold underline">আবার জমা দিন</Link></div>}

      {!filtered && (
        <section className="border-b bg-secondary">
          <div className="mx-auto grid max-w-6xl gap-8 px-4 py-10 md:grid-cols-[1.3fr_1fr] md:py-16">
            <div>
              <span className="inline-flex items-center gap-2 rounded-full border border-primary/30 bg-background px-3 py-1 text-xs font-semibold text-primary"><MapPin className="h-3.5 w-3.5" /> Now piloting at JUST, Jashore</span>
              <h1 className="mt-5 font-display text-4xl font-extrabold leading-[1.05] tracking-tight md:text-6xl">Buy & sell with people <span className="text-primary">from your campus.</span></h1>
              <p className="mt-5 max-w-xl text-lg text-muted-foreground">Every seller is a verified student, teacher or staff member. Meet at your hall, mess or campus gate.</p>
              <div className="mt-6 flex flex-wrap gap-3">
                <LinkButton to="/sell"><Plus className="h-4 w-4" /> Post an item</LinkButton>
                {!session && <LinkButton to="/auth" variant="outline">Get verified</LinkButton>}
              </div>
            </div>
            <div className="hidden gap-3 self-center md:grid">
              {[
                { icon: BadgeCheck, t: "Verified members only", d: "Verify with your university email or an admin-checked ID card to get the green badge." },
                { icon: Phone, t: "Direct contact on campus", d: "Verified members of your university can call or WhatsApp sellers directly — free." },
                { icon: ShieldCheck, t: "Meet safely on campus", d: "Hand over at Boys' hall, Girls' hall or the main gate." },
              ].map((f) => (
                <div key={f.t} className="flex gap-3 rounded-xl border bg-card p-4">
                  <f.icon className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
                  <div><div className="font-semibold">{f.t}</div><div className="text-sm text-muted-foreground">{f.d}</div></div>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {!verified && (
        <section className="mx-auto max-w-6xl px-4 pt-8">
          <div className="grid gap-3 sm:grid-cols-3">
            {[
              { n: "১", t: "ভেরিফাই করুন", d: "ইউনিভার্সিটি ইমেইলের কোড দিন, অথবা আইডি কার্ডের ছবি দিন।" },
              { n: "২", t: "পণ্য পছন্দ করুন", d: "বই, ইলেকট্রনিক্স, সাইকেল — সবই ক্যাম্পাসের মানুষের।" },
              { n: "৩", t: "ক্যাম্পাসে দেখা করুন", d: "সরাসরি Call/WhatsApp করে হল বা গেটে লেনদেন করুন।" },
            ].map((x) => (
              <div key={x.n} className="flex gap-3 rounded-2xl border bg-card p-4 shadow-sm">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-primary font-display text-lg font-bold text-primary-foreground">{x.n}</span>
                <div><div className="font-semibold">{x.t}</div><div className="text-sm text-muted-foreground">{x.d}</div></div>
              </div>
            ))}
          </div>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-accent bg-accent/20 p-4 text-sm">
            <span>🔒 ভেরিফাই না করলে পণ্য দেখা যাবে, কিন্তু কেনা, বিক্রি বা বিক্রেতার নম্বর দেখা যাবে না।</span>
            {session ? <LinkButton to="/profile" size="sm">এখনই ভেরিফাই করুন</LinkButton> : <LinkButton to="/auth" size="sm">লগইন / রেজিস্টার</LinkButton>}
          </div>
        </section>
      )}

      <section className="mx-auto max-w-6xl px-4 py-8">
        <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); set({ q: q.trim() || undefined }); }}>
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search books, laptops, cycles…" className="h-11 pl-9" />
          </div>
          <Button type="submit" className="h-11">Search</Button>
        </form>

        <div className="mt-4 flex gap-2 overflow-x-auto pb-1">
          <Chip on={!sp.get("cat")} onClick={() => set({ cat: undefined })}>All</Chip>
          <Chip on={sp.get("free") === "1"} onClick={() => set({ free: sp.get("free") === "1" ? undefined : "1" })}>🎁 Free</Chip>
          {CATEGORIES.map((c) => <Chip key={c.slug} on={sp.get("cat") === c.slug} onClick={() => set({ cat: c.slug })}>{c.emoji} {c.name}</Chip>)}
        </div>

        {/* 3 equal columns (about 30% each) on tablets and up; each takes the full width on small phones */}
        <div className="mt-3 grid grid-cols-1 gap-3 text-sm sm:grid-cols-3">
          <Select aria-label="University" className="w-full" value={uni} onChange={(e) => set({ uni: e.target.value, dept: undefined })}>
            <option value="ALL">All universities</option>{unis.list.map((u) => <option key={u.code} value={u.code}>{u.code}{u.code === me?.profile.university ? " (mine)" : ""}</option>)}
          </Select>
          <Select aria-label="Department" className="w-full" disabled={deptList.length === 0} value={get("dept")} onChange={(e) => set({ dept: e.target.value || undefined })}>
            <option value="">{deptList.length ? "সব বিভাগ" : "Pick a university first"}</option>{deptList.map((d) => <option key={d} value={d}>{d}</option>)}
          </Select>
          <Select aria-label="Sort" className="w-full" value={get("sort") || "new"} onChange={(e) => set({ sort: e.target.value === "new" ? undefined : e.target.value })}>
            <option value="new">Newest</option><option value="low">Price: low to high</option><option value="high">Price: high to low</option>
          </Select>
        </div>
        {filtered && <div className="mt-2 text-right"><Button variant="outline" size="sm" className="border-primary/40 text-primary hover:border-primary hover:bg-primary/5" onClick={() => { setQ(""); setSp({}, { replace: true }); }}><X className="h-3.5 w-3.5" />Clear filters</Button></div>}

        {home && home.ads.length > 0 && (
          <div className="mt-6 grid gap-3 sm:grid-cols-2">
            {home.ads.map((a) => (
              <a key={a.id} href={a.link_url || undefined} target="_blank" rel="noopener noreferrer sponsored" className="flex gap-3 rounded-xl border border-accent bg-accent/15 p-4">
                {a.image_url && <img src={a.image_url} alt="" className="h-16 w-16 rounded-lg object-cover" />}
                <div className="min-w-0">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Sponsored · {a.advertiser}</div>
                  <div className="font-semibold">{a.headline}</div>
                  {a.body && <div className="line-clamp-2 text-sm text-muted-foreground">{a.body}</div>}
                </div>
              </a>
            ))}
          </div>
        )}

        <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {feed.isLoading && Array.from({ length: 8 }).map((_, i) => <div key={i} className="aspect-[4/5] animate-pulse rounded-xl bg-muted" />)}
          {items.map((l) => <ListingCard key={l.id} l={l} />)}
        </div>
        {feed.error && <p className="mt-6 text-center text-destructive">{(feed.error as Error).message}</p>}
        {feed.isSuccess && items.length === 0 && <div className="mt-6"><Empty>No items found. {!filtered && "Be the first to post something!"}</Empty></div>}
        {feed.hasNextPage && <div className="mt-6 text-center"><Button variant="outline" disabled={feed.isFetchingNextPage} onClick={() => feed.fetchNextPage()}>{feed.isFetchingNextPage ? "Loading…" : "Load more"}</Button></div>}
      </section>
    </>
  );
}
