import { fileUrl } from "../lib/api";
import { Link } from "react-router-dom";
import { MapPin } from "lucide-react";
import { conditionLabel, formatTaka } from "../lib/campus";

export type CardItem = { id: string; title: string; price: number; negotiable: boolean; pickup_spot: string; image: string | null; status: string; university: string; condition: string };

export function ListingCard({ l }: { l: CardItem }) {
  return (
    <Link to={`/listings/${l.id}`} className="group overflow-hidden rounded-xl border bg-card transition hover:border-primary">
      <div className="relative aspect-[4/3] bg-muted">
        {l.image ? <img src={fileUrl(l.image)} alt={l.title} className="h-full w-full object-cover" loading="lazy" /> : <div className="grid h-full place-items-center text-sm text-muted-foreground">No photo</div>}
        {l.status !== "available" && <span className="absolute left-2 top-2 rounded-full bg-foreground px-2 py-0.5 text-xs font-semibold capitalize text-background">{l.status}</span>}
        <span className="absolute right-2 top-2 rounded-full bg-background/90 px-2 py-0.5 text-xs font-semibold">{l.university}</span>
      </div>
      <div className="p-3">
        <div className="line-clamp-1 font-semibold">{l.title}</div>
        <div className="mt-1 flex items-baseline gap-2">
          <span className={"font-display text-lg font-bold " + (l.price === 0 ? "text-verified" : "text-primary")}>{formatTaka(l.price)}</span>
          <span className="text-xs text-muted-foreground">{l.price === 0 ? "দান / give away" : l.negotiable ? "আলোচনা সাপেক্ষে" : "Fixed"}</span>
        </div>
        <div className="mt-1 flex items-center gap-1 text-xs text-muted-foreground">
          <MapPin className="h-3 w-3 shrink-0" /><span className="line-clamp-1">{l.pickup_spot || "Campus"}</span> · {conditionLabel(l.condition)}
        </div>
      </div>
    </Link>
  );
}
