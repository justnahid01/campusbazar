import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Flag, Heart, Link2, MapPin, MessageCircle, Phone, Share2 } from "lucide-react";
import { api, fileUrl } from "../lib/api";
import { useAuth } from "../lib/auth";
import { useUniversities } from "../lib/universities";
import { Lightbox } from "../components/Lightbox";
import { categoryName, conditionLabel, formatTaka, waNumber } from "../lib/campus";
import { Button, ExtButton, Field, Input, LinkButton, Pill, Select, Spinner, Textarea } from "../components/ui";

type Detail = {
  id: string; title: string; description: string; category: string; condition: string; price: number; negotiable: boolean;
  pickup_spot: string; status: "available" | "reserved" | "sold"; university: string; allow_cross_campus: boolean;
  images: { path: string; url: string }[];
  seller: { verified: boolean; full_name?: string; department?: string; university?: string; member_role?: string };
  phone: string | null; mine: boolean; saved: boolean; viewerVerified: boolean; sameCampus: boolean;
};
const REASONS = ["Fake or scam", "Prohibited item", "Wrong price / info", "Already sold", "Other"];

export function ListingPage() {
  const { id = "" } = useParams();
  const { session } = useAuth();
  const unis = useUniversities();
  const nav = useNavigate();
  const qc = useQueryClient();
  const [active, setActive] = useState(0);
  const [zoomed, setZoomed] = useState(false);
  const { data: l, isLoading, error } = useQuery({ queryKey: ["listing", id, session?.user.id ?? null], queryFn: () => api<Detail>(`/listings/${id}`) });

  const refresh = () => { qc.invalidateQueries({ queryKey: ["listing", id] }); qc.invalidateQueries({ queryKey: ["feed"] }); qc.invalidateQueries({ queryKey: ["my-listings"] }); };
  const setStatus = useMutation({
    mutationFn: (status: string) => api(`/listings/${id}/status`, { method: "PATCH", body: { status } }),
    onSuccess: () => { toast.success("Status updated"); refresh(); }, onError: (e: Error) => toast.error(e.message),
  });
  const remove = useMutation({
    mutationFn: () => api(`/listings/${id}`, { method: "DELETE" }),
    onSuccess: () => { toast.success("Listing deleted"); refresh(); nav("/my-listings"); }, onError: (e: Error) => toast.error(e.message),
  });
  const toggleSave = useMutation({
    mutationFn: (saved: boolean) => api(`/saved/${id}`, { method: saved ? "DELETE" : "PUT" }),
    onSuccess: (_d, saved) => { toast.success(saved ? "সেভ তালিকা থেকে সরানো হয়েছে" : "সেভ করা হয়েছে"); qc.invalidateQueries({ queryKey: ["listing", id] }); qc.invalidateQueries({ queryKey: ["saved"] }); },
    onError: (e: Error) => toast.error(e.message),
  });

  if (isLoading) return <main className="mx-auto max-w-5xl px-4 py-10"><Spinner /></main>;
  if (error || !l) return <main className="mx-auto max-w-5xl px-4 py-10"><p>This item isn't available.</p><Link to="/" className="text-primary underline">Back to feed</Link></main>;

  const url = window.location.href;
  return (
    <main className="mx-auto max-w-5xl px-4 py-10">
      <div className="grid gap-8 md:grid-cols-2">
        <div>
          <div className="relative aspect-square overflow-hidden rounded-xl bg-muted">
            {l.images[active] ? (
              <button type="button" onClick={() => setZoomed(true)} aria-label="Open photo to zoom" className="group block h-full w-full cursor-zoom-in">
                <img src={fileUrl(l.images[active]!.url)} alt={l.title} className="h-full w-full object-cover" />
                <span className="absolute bottom-2 right-2 rounded-full bg-black/60 px-3 py-1 text-xs font-medium text-white">🔍 Tap to zoom</span>
              </button>
            ) : <div className="grid h-full place-items-center text-muted-foreground">No photo</div>}
          </div>
          {zoomed && <Lightbox urls={l.images.map((im) => fileUrl(im.url))} start={active} onClose={() => setZoomed(false)} />}
          {l.images.length > 1 && (
            <div className="mt-2 flex gap-2">
              {l.images.map((im, i) => <button key={im.path} onClick={() => setActive(i)} className={`h-16 w-16 overflow-hidden rounded-md border-2 ${i === active ? "border-primary" : "border-transparent"}`}><img src={fileUrl(im.url)} alt="" className="h-full w-full object-cover" /></button>)}
            </div>
          )}
        </div>

        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            <Pill className={l.status === "available" ? "bg-primary text-primary-foreground capitalize" : "bg-muted capitalize"}>{l.status}</Pill>
            <Pill className="border">{l.university}</Pill>
            <Pill className="border">{categoryName(l.category)}</Pill>
            <Pill className="border">{conditionLabel(l.condition)}</Pill>
          </div>
          <h1 className="font-display text-3xl font-bold">{l.title}</h1>
          <p className="text-2xl font-bold text-primary">{formatTaka(l.price)} <span className="text-sm font-normal text-muted-foreground">{l.negotiable ? "Negotiable (আলোচনা সাপেক্ষে)" : "Fixed"}</span></p>
          <p className="flex items-center gap-1 text-sm"><MapPin className="h-4 w-4" /> Pickup: {l.pickup_spot}</p>
          <p className="whitespace-pre-wrap text-muted-foreground">{l.description}</p>

          <div className="rounded-lg border p-3 text-sm">
            {l.seller.full_name ? (
              <>
                <p className="font-medium">{l.seller.full_name} {l.seller.verified && <span className="text-verified">✔ Verified</span>}</p>
                <p className="text-muted-foreground">{l.seller.department} · {unis.name(l.seller.university ?? "")} · <span className="capitalize">{l.seller.member_role}</span></p>
              </>
            ) : <p className="font-medium">Verified campus member <span className="text-verified">✔</span> <span className="font-normal text-muted-foreground">— sign in and verify to see more</span></p>}
          </div>

          {l.mine ? (
            <div className="space-y-2 rounded-lg border p-4">
              <p className="text-sm font-medium">Manage your listing</p>
              <div className="flex flex-wrap gap-2">
                {(["available", "reserved", "sold"] as const).map((s) => <Button key={s} size="sm" variant={l.status === s ? "primary" : "outline"} className="capitalize" onClick={() => setStatus.mutate(s)}>{s}</Button>)}
                <LinkButton to={`/sell?edit=${l.id}`} size="sm" variant="ghost">Edit</LinkButton>
                <Button size="sm" variant="destructive" onClick={() => { if (confirm("এই পণ্যটি ডিলিট করবেন?")) remove.mutate(); }}>Delete</Button>
              </div>
            </div>
          ) : l.status === "sold" ? (
            <p className="rounded-lg bg-muted p-4 text-sm">This item has been sold. Contact is hidden.</p>
          ) : !session ? (
            <div className="rounded-lg border p-4 text-sm"><p>Sign in and verify your university ID to contact the seller.</p><LinkButton to="/auth" size="lg" className="mt-3">Sign in</LinkButton></div>
          ) : !l.viewerVerified ? (
            <div className="rounded-lg border p-4 text-sm"><p>আপনার আইডি ভেরিফাই না হওয়া পর্যন্ত যোগাযোগ বা কেনাকাটা করা যাবে না।</p><LinkButton to="/profile" size="lg" className="mt-3">Verify my ID</LinkButton></div>
          ) : l.sameCampus ? (
            l.phone ? (
              <div className="grid grid-cols-2 gap-3">
                <ExtButton size="lg" href={`tel:${l.phone}`}><Phone className="h-4 w-4" />Call</ExtButton>
                <ExtButton size="lg" variant="outline" href={`https://wa.me/${waNumber(l.phone)}`} target="_blank" rel="noreferrer"><MessageCircle className="h-4 w-4" />WhatsApp</ExtButton>
              </div>
            ) : <p className="text-sm text-muted-foreground">Seller's contact isn't available right now.</p>
          ) : l.allow_cross_campus ? <CrossCampus id={l.id} /> : <p className="text-sm text-muted-foreground">এই পণ্যটি শুধু {l.university}-এর ভেরিফাইড সদস্যদের জন্য।</p>}

          <div className="flex flex-wrap gap-2">
            <ExtButton size="sm" variant="outline" target="_blank" rel="noreferrer" href={`https://wa.me/?text=${encodeURIComponent(`${l.title} — CampusBazar ${url}`)}`}><Share2 className="h-4 w-4" />WhatsApp-এ শেয়ার</ExtButton>
            <Button size="sm" variant="outline" onClick={() => { navigator.clipboard?.writeText(url); toast.success("লিংক কপি হয়েছে"); }}><Link2 className="h-4 w-4" />লিংক কপি</Button>
            <Button size="sm" variant={l.saved ? "primary" : "outline"} onClick={() => session ? toggleSave.mutate(l.saved) : toast.error("সেভ করতে লগইন করুন")}><Heart className={"h-4 w-4 " + (l.saved ? "fill-current" : "")} />{l.saved ? "সেভ করা" : "সেভ"}</Button>
          </div>
          {session && !l.mine && <ReportBox id={l.id} />}
        </div>
      </div>
    </main>
  );
}

function CrossCampus({ id }: { id: string }) {
  const [msg, setMsg] = useState(""); const [offer, setOffer] = useState(""); const [done, setDone] = useState(false);
  const send = useMutation({
    mutationFn: () => api(`/listings/${id}/request`, { method: "POST", body: { message: msg, ...(offer ? { offered_price: Number(offer) } : {}) } }),
    onSuccess: () => setDone(true), onError: (e: Error) => toast.error(e.message),
  });
  if (done) return <p className="rounded-lg bg-secondary p-4 text-sm">✅ Request sent. An admin will contact you to arrange the deal.</p>;
  return (
    <div className="space-y-3 rounded-lg border p-4 text-sm">
      <p>This seller is on another campus. Send a purchase request and an admin will arrange it for you.</p>
      <Field label="Your offer (৳, optional)"><Input type="number" min={0} value={offer} onChange={(e) => setOffer(e.target.value)} /></Field>
      <Field label="Message"><Textarea rows={2} maxLength={500} value={msg} onChange={(e) => setMsg(e.target.value)} /></Field>
      <Button disabled={send.isPending} onClick={() => send.mutate()}>Send request</Button>
    </div>
  );
}

function ReportBox({ id }: { id: string }) {
  const [open, setOpen] = useState(false); const [reason, setReason] = useState(REASONS[0]!); const [details, setDetails] = useState("");
  const send = useMutation({
    mutationFn: () => api(`/listings/${id}/report`, { method: "POST", body: { reason, details } }),
    onSuccess: () => { toast.success("Reported to moderators"); setOpen(false); }, onError: (e: Error) => toast.error(e.message),
  });
  if (!open) return <button onClick={() => setOpen(true)} className="flex items-center gap-1 text-xs text-muted-foreground hover:text-destructive"><Flag className="h-3 w-3" />Report this listing</button>;
  return (
    <div className="space-y-2 rounded-lg border p-3">
      <Select value={reason} onChange={(e) => setReason(e.target.value)}>{REASONS.map((r) => <option key={r}>{r}</option>)}</Select>
      <Textarea placeholder="Details" maxLength={1000} value={details} onChange={(e) => setDetails(e.target.value)} />
      <Button size="sm" variant="destructive" disabled={send.isPending} onClick={() => send.mutate()}>Submit report</Button>
    </div>
  );
}
