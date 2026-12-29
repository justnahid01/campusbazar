import { useEffect, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { useInfiniteQuery, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { api, apiImageUrl } from "../lib/api";
import { useAuth } from "../lib/auth";
import { Button, Card, Empty, Field, Input, Select, Spinner, Textarea, VerifiedBadge } from "../components/ui";

const TABS = ["verifications", "requests", "reports", "listings", "members", "notices", "ads", "universities"] as const;
type Tab = (typeof TABS)[number];
const TAB_LABEL: Record<Tab, string> = { verifications: "Verifications", requests: "Cross-campus", reports: "Reports", listings: "All listings", members: "Members", notices: "নোটিশ", ads: "Ads", universities: "Universities" };

/** Fetches one admin list page by page, and gives back a helper that runs an action then refreshes. */
function useAdminList<T>(path: string) {
  const qc = useQueryClient();
  const q = useInfiniteQuery({
    queryKey: ["admin", path], initialPageParam: 0,
    queryFn: ({ pageParam }) => api<{ items: T[]; hasMore: boolean }>(`/admin/${path}?page=${pageParam}`),
    getNextPageParam: (last, all) => (last.hasMore ? all.length : undefined),
  });
  const act = async (fn: () => Promise<unknown>, ok?: string) => {
    try { await fn(); if (ok) toast.success(ok); qc.invalidateQueries({ queryKey: ["admin"] }); }
    catch (e) { toast.error((e as Error).message); }
  };
  return {
    items: q.data?.pages.flatMap((p) => p.items), loading: q.isLoading, error: q.error as Error | null, retry: () => { void q.refetch(); },
    more: q.hasNextPage ? () => { void q.fetchNextPage(); } : undefined, loadingMore: q.isFetchingNextPage, act,
  };
}
type List = ReturnType<typeof useAdminList>;

export function AdminPage() {
  const { me, meLoading } = useAuth();
  const [tab, setTab] = useState<Tab>("verifications");
  if (meLoading) return <main className="mx-auto max-w-5xl px-4 py-10"><Spinner /></main>;
  if (!me?.isAdmin) return <main className="mx-auto max-w-5xl px-4 py-10"><p>You don't have access to this page.</p></main>;
  return (
    <main className="mx-auto max-w-5xl px-4 py-10">
      <h1 className="font-display text-3xl font-bold">Admin dashboard</h1>
      <Stats />
      <div className="mt-6 flex flex-wrap gap-1 rounded-lg bg-muted p-1">
        {TABS.map((t) => <button key={t} onClick={() => setTab(t)} className={"rounded-md px-3 py-1.5 text-sm font-medium " + (tab === t ? "bg-card shadow-sm" : "text-muted-foreground")}>{TAB_LABEL[t]}</button>)}
      </div>
      <div className="mt-4 space-y-3">
        {tab === "verifications" && <Verifications />}
        {tab === "requests" && <Requests />}
        {tab === "reports" && <Reports />}
        {tab === "listings" && <Listings />}
        {tab === "members" && <Members me={me.profile.id} isOwner={me.isOwner} />}
        {tab === "notices" && <Notices />}
        {tab === "ads" && <Ads />}
        {tab === "universities" && (me.isOwner ? <Universities /> : (
          <Card>
            <h2 className="font-semibold">Only the owner can manage universities</h2>
            <p className="mt-2 text-sm text-muted-foreground">You are signed in as <b>{me.email}</b>, which is an admin but not the owner. The owner is the account whose email equals <code>OWNER_EMAIL</code> in <code>backend/.env</code>. To become the owner: put <b>{me.email}</b> in that line, stop the server (Ctrl+C), run <code>npm run dev</code> again, and refresh this page.</p>
          </Card>
        ))}
      </div>
    </main>
  );
}

function Stats() {
  const { data } = useQuery({ queryKey: ["admin", "stats"], queryFn: () => api<Record<string, number>>("/admin/stats") });
  const items: [string, string][] = [["members", "মোট মেম্বার"], ["verified", "ভেরিফাইড"], ["pending", "পেন্ডিং রিভিউ"], ["listings", "সক্রিয় প্রডাক্ট"], ["hidden", "লুকানো প্রডাক্ট"], ["reports", "খোলা রিপোর্ট"]];
  return (
    <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
      {items.map(([k, label]) => <div key={k} className="rounded-xl border bg-card p-4"><div className="font-display text-2xl font-bold">{data?.[k] ?? "—"}</div><div className="text-xs text-muted-foreground">{label}</div></div>)}
    </div>
  );
}

function Wait({ list, empty, children }: { list: Pick<List, "loading" | "error" | "retry" | "more" | "loadingMore">; empty: boolean; children: ReactNode }) {
  if (list.loading) return <Spinner />;
  if (list.error) return <div className="rounded-xl border border-destructive/30 bg-destructive/5 p-6 text-center"><p className="text-destructive">{list.error.message}</p><Button className="mt-3" size="sm" onClick={list.retry}>Try again</Button></div>;
  if (empty) return <Empty>Nothing here.</Empty>;
  return <>{children}{list.more && <div className="pt-2 text-center"><Button variant="outline" disabled={list.loadingMore} onClick={list.more}>{list.loadingMore ? "Loading…" : "Load more"}</Button></div>}</>;
}
const row = "flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card p-4";

type Ver = { id: string; kind: string; university: string; full_name: string; phone: string; department: string; session: string; semester: string; member_role: string; prev_full_name: string | null; prev_phone: string | null; prev_department: string | null; prev_session: string | null; prev_semester: string | null; created_at: string };
function Verifications() {
  const list = useAdminList<Ver>("verifications");
  const { items, act } = list;
  return <Wait list={list} empty={!items?.length}>{items?.map((r) => <VerCard key={r.id} r={r} act={act} />)}</Wait>;
}
function VerCard({ r, act }: { r: Ver; act: (fn: () => Promise<unknown>, ok?: string) => Promise<void> }) {
  const [note, setNote] = useState(""); const [url, setUrl] = useState<string | null>(null);
  const changed = (prev: string | null, next: string) => !!prev && prev !== next;
  const view = async () => { try { setUrl(await apiImageUrl(`/admin/verifications/${r.id}/id-card`)); } catch (e) { toast.error((e as Error).message); } };
  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);
  const review = (approve: boolean) => act(() => api(`/admin/verifications/${r.id}/review`, { method: "POST", body: { approve, note } }), approve ? "Approved" : "Rejected");
  const cols = [["Name", r.prev_full_name, r.full_name], ["Phone", r.prev_phone, r.phone], ["Department", r.prev_department, r.department], ["Session", r.prev_session, r.session], ["Semester", r.prev_semester, r.semester]] as const;
  return (
    <Card>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div><div className="font-semibold">{r.full_name} <span className="text-xs font-normal text-muted-foreground">({r.kind === "initial" ? "new" : "profile update"})</span></div><div className="text-sm capitalize text-muted-foreground">{r.member_role} · {r.university} · {r.phone}</div></div>
        <span className="text-xs text-muted-foreground">{new Date(r.created_at).toLocaleString()}</span>
      </div>
      <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-3 lg:grid-cols-5">
        {cols.map(([label, prev, next]) => <div key={label}><dt className="text-xs uppercase text-muted-foreground">{label}</dt><dd className="font-medium">{r.kind === "profile_update" && changed(prev, next) && <span className="mr-1 text-muted-foreground line-through">{prev}</span>}{next}</dd></div>)}
      </dl>
      <div className="mt-4">{url ? <img src={url} alt="ID card" className="max-h-80 rounded-lg border" /> : <Button variant="outline" size="sm" onClick={view}>View ID card</Button>}</div>
      <div className="mt-4 flex flex-wrap gap-2">
        <Input placeholder="Note to member (optional)" value={note} onChange={(e) => setNote(e.target.value)} className="max-w-sm" />
        <Button variant="verified" onClick={() => review(true)}>Approve</Button>
        <Button variant="destructive" onClick={() => review(false)}>Reject</Button>
      </div>
    </Card>
  );
}

type Req = { id: string; message: string; offered_price: number | null; status: string; listings: { id: string; title: string; university: string } | null; profiles: { full_name: string; phone: string; university: string } | null };
function Requests() {
  const list = useAdminList<Req>("requests");
  const { items, act } = list;
  return <Wait list={list} empty={!items?.length}>{items?.map((r) => (
    <Card key={r.id} className="text-sm">
      <p className="font-medium">{r.listings ? <Link to={`/listings/${r.listings.id}`} className="underline">{r.listings.title}</Link> : "Listing"} <span className="text-muted-foreground">({r.listings?.university})</span></p>
      <p>Buyer: {r.profiles?.full_name} · {r.profiles?.university} · {r.profiles?.phone || "no phone"}</p>
      {r.offered_price != null && <p>Offer: ৳{r.offered_price}</p>}
      {r.message && <p className="text-muted-foreground">"{r.message}"</p>}
      <Select className="mt-3 w-56 capitalize" value={r.status} onChange={(e) => act(() => api(`/admin/requests/${r.id}`, { method: "PATCH", body: { status: e.target.value } }))}>
        {["new", "contacting", "agreed", "completed", "cancelled"].map((s) => <option key={s}>{s}</option>)}
      </Select>
    </Card>
  ))}</Wait>;
}

type Rep = { id: string; listing_id: string | null; listing_title: string; reason: string; details: string; listings: { hidden: boolean; deleted_at: string | null } | null };
function Reports() {
  const list = useAdminList<Rep>("reports");
  const { items, act } = list;
  return <Wait list={list} empty={!items?.length}>{items?.map((r) => (
    <Card key={r.id} className="text-sm">
      <p className="font-medium">{r.listing_id && !r.listings?.deleted_at ? <Link to={`/listings/${r.listing_id}`} className="underline">{r.listing_title}</Link> : <>{r.listing_title} <span className="text-muted-foreground">(deleted)</span></>} {r.listings?.hidden && <span className="text-destructive">(hidden)</span>}</p>
      <p>Reason: {r.reason}</p>{r.details && <p className="text-muted-foreground">{r.details}</p>}
      <div className="mt-2 flex gap-2">
        <Button size="sm" variant="destructive" onClick={() => act(() => api(`/admin/reports/${r.id}`, { method: "POST", body: { action: "hide" } }), "Done")}>Hide listing</Button>
        <Button size="sm" variant="outline" onClick={() => act(() => api(`/admin/reports/${r.id}`, { method: "POST", body: { action: "dismiss" } }), "Dismissed")}>Dismiss</Button>
      </div>
    </Card>
  ))}</Wait>;
}

type Lst = { id: string; title: string; price: number; status: string; hidden: boolean; profiles: { full_name: string } | null };
function Listings() {
  const list = useAdminList<Lst>("listings");
  const { items, act } = list;
  const [q, setQ] = useState("");
  const rows = (items ?? []).filter((l) => l.title.toLowerCase().includes(q.toLowerCase()));
  const patch = (id: string, body: object) => act(() => api(`/admin/listings/${id}`, { method: "PATCH", body }), "আপডেট হয়েছে");
  return (
    <>
      <Input placeholder="প্রডাক্ট খুঁজুন…" value={q} onChange={(e) => setQ(e.target.value)} className="max-w-sm" />
      <Wait list={list} empty={!rows.length}>{rows.map((l) => (
        <div key={l.id} className={row}>
          <div className="min-w-0">
            <Link to={`/listings/${l.id}`} className="font-semibold hover:underline">{l.title}</Link>
            <div className="text-sm text-muted-foreground">৳{l.price} · {l.profiles?.full_name || "—"} {l.hidden && <span className="ml-1 rounded-full bg-destructive/10 px-2 text-destructive">লুকানো</span>}</div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Select className="w-auto" value={l.status} onChange={(e) => patch(l.id, { status: e.target.value })}><option value="available">Available</option><option value="reserved">Reserved</option><option value="sold">Sold</option></Select>
            <Button size="sm" variant="outline" onClick={() => patch(l.id, { hidden: !l.hidden })}>{l.hidden ? "দেখাও" : "লুকাও"}</Button>
            <Button size="sm" variant="destructive" onClick={() => { if (confirm("এই প্রডাক্টটি ডিলিট করবেন?")) act(() => api(`/admin/listings/${l.id}`, { method: "DELETE" }), "ডিলিট হয়েছে"); }}>ডিলিট</Button>
          </div>
        </div>
      ))}</Wait>
    </>
  );
}

type Mem = { id: string; full_name: string; phone: string; department: string; session: string; member_role: string; verification_status: string; banned: boolean; is_admin: boolean };
function Members({ me, isOwner }: { me: string; isOwner: boolean }) {
  const list = useAdminList<Mem>("members");
  const { items, act } = list;
  const [q, setQ] = useState("");
  const rows = (items ?? []).filter((m) => `${m.full_name} ${m.phone} ${m.department}`.toLowerCase().includes(q.toLowerCase()));
  return (
    <>
      <Input placeholder="নাম, ফোন বা বিভাগ দিয়ে খুঁজুন…" value={q} onChange={(e) => setQ(e.target.value)} className="max-w-sm" />
      <Wait list={list} empty={!rows.length}>{rows.map((m) => (
        <div key={m.id} className={row}>
          <div>
            <div className="flex items-center gap-2 font-semibold">{m.full_name || "—"} <VerifiedBadge status={m.verification_status} />{m.is_admin && <span className="rounded-full bg-accent px-2 text-xs">Admin</span>}{m.banned && <span className="rounded-full bg-destructive px-2 text-xs text-destructive-foreground">Banned</span>}</div>
            <div className="text-sm capitalize text-muted-foreground">{m.member_role} · {m.department || "—"} · {m.session || "—"} · {m.phone || "—"}</div>
          </div>
          <div className="flex flex-wrap gap-2">
            {m.id !== me && (!m.is_admin || isOwner) && (
              <>
                <Select className="w-auto" value={m.verification_status} onChange={(e) => act(() => api(`/admin/members/${m.id}/status`, { method: "PUT", body: { status: e.target.value } }), "স্ট্যাটাস বদলানো হয়েছে")}>
                  <option value="unverified">Unverified</option><option value="pending">Pending</option><option value="verified">Verified</option><option value="rejected">Rejected</option>
                </Select>
                <Button size="sm" variant={m.banned ? "outline" : "destructive"} onClick={() => { if (confirm(m.banned ? "Unban this member?" : "Ban this member? They lose access and can't re-apply.")) act(() => api(`/admin/members/${m.id}/ban`, { method: "PUT", body: { banned: !m.banned } }), m.banned ? "Unbanned" : "Banned"); }}>{m.banned ? "Unban" : "Ban"}</Button>
              </>
            )}
            {isOwner && m.id !== me && <Button size="sm" variant="outline" onClick={() => { if (confirm(m.is_admin ? "অ্যাডমিন ক্ষমতা সরাবেন?" : "এই মেম্বারকে অ্যাডমিন বানাবেন?")) act(() => api(`/admin/members/${m.id}/admin`, { method: "PUT", body: { admin: !m.is_admin } }), "রোল আপডেট হয়েছে"); }}>{m.is_admin ? "অ্যাডমিন সরাও" : "অ্যাডমিন বানাও"}</Button>}
          </div>
        </div>
      ))}</Wait>
    </>
  );
}

type Not = { id: string; message: string; active: boolean };
function Notices() {
  const list = useAdminList<Not>("notices");
  const { items, act } = list;
  const [msg, setMsg] = useState("");
  const add = () => { if (msg.trim()) act(async () => { await api("/admin/notices", { method: "POST", body: { message: msg } }); setMsg(""); }, "নোটিশ প্রকাশ হয়েছে"); };
  return (
    <>
      <div className="flex gap-2"><Input placeholder="হোমপেজে দেখানোর নোটিশ লিখুন…" value={msg} maxLength={200} onChange={(e) => setMsg(e.target.value)} /><Button onClick={add}>প্রকাশ করুন</Button></div>
      <Wait list={list} empty={!items?.length}>{items?.map((n) => (
        <div key={n.id} className={row}>
          <span className="min-w-0">{n.message} {!n.active && <span className="text-xs text-muted-foreground">(বন্ধ)</span>}</span>
          <div className="flex gap-2">
            <Button size="sm" variant="outline" onClick={() => act(() => api(`/admin/notices/${n.id}`, { method: "PATCH", body: { active: !n.active } }))}>{n.active ? "বন্ধ" : "চালু"}</Button>
            <Button size="sm" variant="destructive" onClick={() => act(() => api(`/admin/notices/${n.id}`, { method: "DELETE" }))}>ডিলিট</Button>
          </div>
        </div>
      ))}</Wait>
    </>
  );
}

type Ad = { id: string; advertiser: string; headline: string; active: boolean; ends_on: string | null };
function Ads() {
  const list = useAdminList<Ad>("ads");
  const { items, act } = list;
  const empty = { advertiser: "", headline: "", body: "", link_url: "", image_url: "", ends_on: "" };
  const [f, setF] = useState(empty);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });
  return (
    <>
      <Card>
        <h3 className="font-semibold">New ad</h3>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <Input placeholder="Advertiser name" value={f.advertiser} onChange={set("advertiser")} />
          <Input placeholder="Headline" value={f.headline} onChange={set("headline")} />
          <Input placeholder="Short text (optional)" value={f.body} onChange={set("body")} />
          <Input placeholder="Link https://… (optional)" value={f.link_url} onChange={set("link_url")} />
          <Input placeholder="Image link https://… (optional)" value={f.image_url} onChange={set("image_url")} />
          <Input type="date" title="Ends on (optional)" value={f.ends_on} onChange={set("ends_on")} />
        </div>
        <Button className="mt-3" onClick={() => act(async () => { await api("/admin/ads", { method: "POST", body: f }); setF(empty); }, "Ad created")}>Create ad</Button>
      </Card>
      <Wait list={list} empty={!items?.length}>{items?.map((a) => (
        <div key={a.id} className={row}>
          <span><b>{a.headline}</b> · {a.advertiser} {a.ends_on && <span className="text-xs text-muted-foreground">(till {a.ends_on})</span>} {!a.active && <span className="text-xs text-muted-foreground">(off)</span>}</span>
          <div className="flex gap-2">
            <Button size="sm" variant="outline" onClick={() => act(() => api(`/admin/ads/${a.id}`, { method: "PATCH", body: { active: !a.active } }))}>{a.active ? "Turn off" : "Turn on"}</Button>
            <Button size="sm" variant="destructive" onClick={() => act(() => api(`/admin/ads/${a.id}`, { method: "DELETE" }))}>Delete</Button>
          </div>
        </div>
      ))}</Wait>
    </>
  );
}

// ---------- Universities (owner only) ----------
type UniRow = { id: string; code: string; name: string; email_domains: string[]; departments: string[]; pickup_spots: string[]; active: boolean; members: number };
const splitList = (s: string) => s.split(/[\n,]+/).map((x) => x.trim()).filter(Boolean);
function Universities() {
  const qc = useQueryClient();
  const { data, isLoading, error } = useQuery({ queryKey: ["admin", "universities"], queryFn: () => api<{ items: UniRow[] }>("/admin/universities") });
  const [editing, setEditing] = useState<UniRow | "new" | null>(null);
  const done = () => { setEditing(null); void qc.invalidateQueries({ queryKey: ["admin"] }); void qc.invalidateQueries({ queryKey: ["universities"] }); };
  const act = async (fn: () => Promise<unknown>, ok: string) => { try { await fn(); toast.success(ok); done(); } catch (e) { toast.error((e as Error).message); } };
  if (isLoading) return <Spinner />;
  if (error) return <p className="text-destructive">{(error as Error).message}</p>;
  return (
    <>
      <div className="flex justify-end"><Button onClick={() => setEditing("new")}>+ Add university</Button></div>
      {editing && <UniForm key={typeof editing === "string" ? "new" : editing.id} u={editing === "new" ? null : editing} onDone={done} onCancel={() => setEditing(null)} />}
      {data?.items.map((u) => (
        <div key={u.id} className={row}>
          <div className="min-w-0">
            <div className="font-semibold">{u.name} <span className="text-xs font-normal text-muted-foreground">({u.code}){!u.active && " · switched off"}</span></div>
            <div className="text-sm text-muted-foreground">Email: {u.email_domains.length ? u.email_domains.map((d) => "@" + d).join(", ") : "none (ID card only)"} · {u.departments.length} departments · {u.members} members</div>
          </div>
          <div className="flex gap-2">
            <Button size="sm" variant="outline" onClick={() => setEditing(u)}>Edit</Button>
            <Button size="sm" variant="outline" onClick={() => act(() => api(`/admin/universities/${u.id}`, { method: "PUT", body: { name: u.name, email_domains: u.email_domains, departments: u.departments, pickup_spots: u.pickup_spots, active: !u.active } }), u.active ? "Switched off" : "Switched on")}>{u.active ? "Switch off" : "Switch on"}</Button>
            {u.members === 0 && <Button size="sm" variant="destructive" onClick={() => { if (confirm(`Delete ${u.name}?`)) void act(() => api(`/admin/universities/${u.id}`, { method: "DELETE" }), "Deleted"); }}>Delete</Button>}
          </div>
        </div>
      ))}
    </>
  );
}
function UniForm({ u, onDone, onCancel }: { u: UniRow | null; onDone: () => void; onCancel: () => void }) {
  const [f, setF] = useState({ code: u?.code ?? "", name: u?.name ?? "", domains: (u?.email_domains ?? []).join(", "), departments: (u?.departments ?? []).join("\n"), pickup_spots: (u?.pickup_spots ?? []).join("\n") });
  const [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const body = { name: f.name, email_domains: splitList(f.domains).map((d) => d.replace(/^@/, "")), departments: splitList(f.departments), pickup_spots: splitList(f.pickup_spots) };
      if (u) await api(`/admin/universities/${u.id}`, { method: "PUT", body: { ...body, active: u.active } });
      else await api("/admin/universities", { body: { ...body, code: f.code } });
      toast.success(u ? "Saved" : "University added");
      onDone();
    } catch (err) { toast.error((err as Error).message); }
    finally { setBusy(false); }
  }
  return (
    <Card>
      <form onSubmit={submit} className="space-y-4">
        <h2 className="font-semibold">{u ? `Edit ${u.code}` : "Add a university"}</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Short name" hint={u ? "Can't be changed" : "2-12 letters/numbers, e.g. KU"}><Input required disabled={!!u} maxLength={12} value={f.code} onChange={(e) => setF({ ...f, code: e.target.value.toUpperCase() })} /></Field>
          <Field label="Full name"><Input required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="e.g. Khulna University" /></Field>
        </div>
        <Field label="Email ending (for student email verification)" hint="Only the last part, without @. Example: ku.ac.bd. Several are allowed, separated by commas. Leave empty to allow ID card verification only."><Input value={f.domains} onChange={(e) => setF({ ...f, domains: e.target.value })} placeholder="ku.ac.bd" /></Field>
        <Field label="Departments" hint="One per line (or separated by commas). Members pick from this list."><Textarea rows={5} value={f.departments} onChange={(e) => setF({ ...f, departments: e.target.value })} /></Field>
        <Field label="Campus pickup spots (required)" hint="Where buyers and sellers meet on THIS campus, e.g. a hall, library or gate. One per line. Sellers choose from this list. At least one."><Textarea required rows={5} value={f.pickup_spots} onChange={(e) => setF({ ...f, pickup_spots: e.target.value })} placeholder={"Central Library\nMain Gate\nBoys' Hall"} /></Field>
        <div className="flex gap-2"><Button disabled={busy}>{busy ? "Saving…" : "Save"}</Button><Button type="button" variant="ghost" onClick={onCancel}>Cancel</Button></div>
      </form>
    </Card>
  );
}
