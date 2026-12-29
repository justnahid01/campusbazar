import { useEffect, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ImagePlus, Star, X } from "lucide-react";
import { api, fileUrl } from "../lib/api";
import { useAuth } from "../lib/auth";
import { compressImage } from "../lib/image";
import { CATEGORIES, CONDITIONS } from "../lib/campus";
import { useUniversities } from "../lib/universities";
import { Button, Field, Input, LinkButton, Select, Spinner, Textarea } from "../components/ui";

type Existing = { title: string; description: string; category: string; condition: string; department: string; price: number; negotiable: boolean; pickup_spot: string; allow_cross_campus: boolean; images: { path: string; url: string }[]; mine: boolean };

/** key={...} makes React start a fresh form whenever you switch between "new item" and "edit item". */
export function SellPage() {
  const [sp] = useSearchParams();
  const edit = sp.get("edit");
  return <SellForm key={edit ?? "new"} edit={edit} />;
}

function SellForm({ edit }: { edit: string | null }) {
  const { me, meLoading, verified } = useAuth();
  const nav = useNavigate();
  const qc = useQueryClient();
  const [f, setF] = useState({ title: "", description: "", category: "books", condition: "good", department: "", price: "", negotiable: true, pickup_spot: "", allow_cross_campus: false });
  const unis = useUniversities();
  const myUni = unis.find(me?.profile.university);
  const departments = myUni?.departments ?? [];
  const pickupSpots = myUni?.pickup_spots ?? [];
  // One list of photos: saved ones (path/url) and new ones (file/preview). The FIRST one is the cover.
  type Photo = { key: string; path?: string; url: string; file?: File };
  const [photos, setPhotos] = useState<Photo[]>([]);
  const photosRef = useRef<Photo[]>([]);
  photosRef.current = photos;
  useEffect(() => () => { photosRef.current.forEach((p) => { if (p.file) URL.revokeObjectURL(p.url); }); }, []);
  const [busy, setBusy] = useState(false);
  const [loadingEdit, setLoadingEdit] = useState(!!edit);

  useEffect(() => {
    if (!edit) return;
    api<Existing>(`/listings/${edit}`).then((d) => {
      if (!d.mine) { toast.error("You can only edit your own items"); nav("/my-listings"); return; }
      setF({ title: d.title, description: d.description, category: d.category, condition: d.condition, department: d.department, price: String(d.price), negotiable: d.negotiable, pickup_spot: d.pickup_spot, allow_cross_campus: d.allow_cross_campus });
      setPhotos(d.images.map((im) => ({ key: im.path, path: im.path, url: fileUrl(im.url) })));
    }).catch((e: Error) => { toast.error(e.message); nav("/my-listings"); }).finally(() => setLoadingEdit(false));
  }, [edit, nav]);

  if (meLoading || loadingEdit) return <main className="mx-auto max-w-2xl px-4 py-10"><Spinner /></main>;
  if (!verified) {
    return (
      <main className="mx-auto max-w-xl px-4 py-16 text-center">
        <h1 className="font-display text-2xl font-bold">শুধু ভেরিফাইড সদস্যরা পণ্য বিক্রি করতে পারবেন</h1>
        <p className="mt-2 text-muted-foreground">Only verified members can post items. Please verify your ID first.</p>
        <LinkButton to="/profile" className="mt-6">Verify my ID</LinkButton>
      </main>
    );
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const price = parseInt(f.price, 10);
    if (!f.title.trim() || !(price >= 0)) return toast.error("Title and a valid price are required");
    if (!f.pickup_spot.trim()) return toast.error("Choose a campus pickup spot");
    if (photos.length < 1) return toast.error("Add at least 1 photo");
    setBusy(true);
    try {
      const body = new FormData();
      for (const [k, v] of Object.entries(f)) body.set(k, String(v));
      // "order" = final photo order. Saved photos are named by id, new uploads as new:0, new:1...
      let n = 0;
      const order = photos.map((p) => (p.file ? `new:${n++}` : p.path!));
      body.set("order", JSON.stringify(order));
      for (const p of photos) if (p.file) body.append("images", await compressImage(p.file));
      const r = await api<{ id: string }>(edit ? `/listings/${edit}` : "/listings", { method: edit ? "PUT" : "POST", body });
      await qc.invalidateQueries({ queryKey: ["feed"] });
      toast.success(edit ? "Listing updated" : "Your item is live!");
      nav(`/listings/${r.id}`);
    } catch (err) { toast.error((err as Error).message); }
    finally { setBusy(false); }
  }

  const room = 5 - photos.length;
  const addFiles = (list: FileList | null) => {
    const add = Array.from(list ?? []).slice(0, room).map((file) => ({ key: `n${Date.now()}${Math.random()}`, file, url: URL.createObjectURL(file) }));
    if (add.length) setPhotos([...photos, ...add]);
  };
  const removePhoto = (key: string) => {
    const p = photos.find((x) => x.key === key);
    if (p?.file) URL.revokeObjectURL(p.url);
    setPhotos(photos.filter((x) => x.key !== key));
  };
  const makeCover = (key: string) => { const p = photos.find((x) => x.key === key); if (p) setPhotos([p, ...photos.filter((x) => x.key !== key)]); };
  const isFree = f.price === "0";
  return (
    <main className="mx-auto max-w-2xl px-4 py-10">
      <h1 className="font-display text-3xl font-bold">{edit ? "Edit listing" : "Post an item"}</h1>
      <form onSubmit={submit} className="mt-6 space-y-5">
        <Field label="Title"><Input value={f.title} maxLength={100} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder="e.g. Engineering Mathematics by K.A. Stroud" /></Field>
        <Field label="Description"><Textarea rows={4} maxLength={2000} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Category"><Select value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })}>{CATEGORIES.map((c) => <option key={c.slug} value={c.slug}>{c.emoji} {c.name}</option>)}</Select></Field>
          <Field label="Condition"><Select value={f.condition} onChange={(e) => setF({ ...f, condition: e.target.value })}>{CONDITIONS.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}</Select></Field>
        </div>
        <Field label="Department (কোন বিভাগের জন্য দরকারি)"><Select value={f.department} onChange={(e) => setF({ ...f, department: e.target.value })}><option value="">সব বিভাগ / প্রযোজ্য নয়</option>{departments.map((d) => <option key={d} value={d}>{d}</option>)}</Select></Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Price (৳)"><Input type="number" min={0} disabled={isFree} value={f.price} onChange={(e) => setF({ ...f, price: e.target.value })} /></Field>
          <div className="space-y-2 pb-2 pt-1 text-sm sm:pt-7">
            <label className="flex items-center gap-3"><input type="checkbox" checked={isFree} onChange={(e) => setF({ ...f, price: e.target.checked ? "0" : "", negotiable: e.target.checked ? false : f.negotiable })} className="h-4 w-4" />🎁 Free — I'm giving it away (দান)</label>
            {!isFree && <label className="flex items-center gap-3"><input type="checkbox" checked={f.negotiable} onChange={(e) => setF({ ...f, negotiable: e.target.checked })} className="h-4 w-4" />Negotiable (আলোচনা সাপেক্ষে)</label>}
          </div>
        </div>
        <div>
          <span className="text-sm font-medium">Campus pickup spot</span>
          <div className="mt-1.5 flex flex-wrap gap-2">
            {pickupSpots.map((sp) => (
              <button type="button" key={sp} onClick={() => setF({ ...f, pickup_spot: sp })} className={`rounded-full border-2 px-4 py-1.5 text-sm font-semibold transition ${f.pickup_spot === sp ? "border-primary bg-primary text-primary-foreground" : "border-primary/20 hover:border-primary"}`}>{sp}</button>
            ))}
          </div>
          <Input className="mt-2" maxLength={80} value={f.pickup_spot} onChange={(e) => setF({ ...f, pickup_spot: e.target.value })} placeholder="অথবা নিজে লিখুন (যেমন: মেস, ক্যাফেটেরিয়া)" />
        </div>
        <label className="flex items-start gap-3 rounded-lg border p-3 text-sm">
          <input type="checkbox" checked={f.allow_cross_campus} onChange={(e) => setF({ ...f, allow_cross_campus: e.target.checked })} className="mt-1 h-4 w-4" />
          <span>Allow buyers from other campuses <span className="block text-xs text-muted-foreground">Only matters once more universities join. They send a request and an admin arranges the deal.</span></span>
        </label>
        <p className="rounded-lg bg-muted p-3 text-xs text-muted-foreground">📞 Buyers see the phone number saved in your profile ({me?.profile.phone}). Only verified members of your own university can see it. To change it, update your profile.</p>
        <div>
          <span className="text-sm font-medium">Photos (1 to 5)</span>
          {photos.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-3">
              {photos.map((p, i) => (
                <div key={p.key} className="w-24">
                  <div className="relative h-24 w-24">
                    <img src={p.url} alt="" className={"h-full w-full rounded-md object-cover " + (i === 0 ? "ring-2 ring-primary" : "")} />
                    {i === 0 && <span className="absolute left-1 top-1 rounded bg-primary px-1.5 py-0.5 text-[10px] font-bold text-primary-foreground">COVER</span>}
                    <button type="button" aria-label="Remove this photo" onClick={() => removePhoto(p.key)} className="absolute -right-2 -top-2 grid h-6 w-6 place-items-center rounded-full bg-destructive text-destructive-foreground shadow"><X className="h-3.5 w-3.5" /></button>
                  </div>
                  {i > 0 && <button type="button" onClick={() => makeCover(p.key)} className="mt-1 flex w-full items-center justify-center gap-1 rounded border py-0.5 text-[11px] hover:border-primary"><Star className="h-3 w-3" />Make cover</button>}
                </div>
              ))}
            </div>
          )}
          {room > 0 && (
            <label
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => { e.preventDefault(); addFiles(e.dataTransfer.files); }}
              className="mt-3 flex cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-primary/40 bg-primary/5 px-4 py-6 text-center hover:border-primary hover:bg-primary/10"
            >
              <ImagePlus className="h-8 w-8 text-primary" />
              <span className="font-semibold text-primary">Tap here to add photos</span>
              <span className="text-xs text-muted-foreground">{photos.length} of 5 added · you can add {room} more</span>
              <input type="file" accept="image/*" multiple className="sr-only" onChange={(e) => { addFiles(e.target.files); e.target.value = ""; }} />
            </label>
          )}
          {photos.length === 0 && <p className="mt-1 text-xs text-destructive">At least 1 photo is needed.</p>}
          <p className="mt-1 text-xs text-muted-foreground">Wrong photo? Tap the red ✕ to remove it. The cover photo is the one buyers see first.</p>
          <p className="mt-1 text-xs text-muted-foreground">Photos are shrunk automatically and location data is removed.</p>
        </div>
        <Button type="submit" size="lg" disabled={busy} className="w-full">{busy ? "Saving…" : edit ? "Save changes" : "Publish listing"}</Button>
      </form>
    </main>
  );
}
