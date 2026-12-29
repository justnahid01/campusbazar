import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { api } from "../lib/api";
import { formatTaka } from "../lib/campus";
import { ListingCard, type CardItem } from "../components/ListingCard";
import { Empty, LinkButton, Spinner } from "../components/ui";

export function MyListings() {
  const { data, isLoading } = useQuery({ queryKey: ["my-listings"], queryFn: () => api<{ items: { id: string; title: string; price: number; status: string; hidden: boolean }[] }>("/my-listings") });
  return (
    <main className="mx-auto max-w-3xl px-4 py-10">
      <div className="flex items-center justify-between"><h1 className="font-display text-3xl font-bold">My listings</h1><LinkButton to="/sell">+ Post item</LinkButton></div>
      <div className="mt-6 space-y-2">
        {isLoading ? <Spinner /> : data?.items.length ? data.items.map((l) => (
          <Link key={l.id} to={`/listings/${l.id}`} className="flex items-center justify-between gap-3 rounded-lg border bg-card p-4 hover:bg-muted">
            <span className="font-medium">{l.title}</span>
            <span className="text-sm text-muted-foreground">{formatTaka(l.price)} · <span className="capitalize">{l.status}</span>{l.hidden && " · hidden by admin"}</span>
          </Link>
        )) : <Empty>You haven't posted anything yet.</Empty>}
      </div>
    </main>
  );
}

export function Saved() {
  const { data, isLoading } = useQuery({ queryKey: ["saved", "list"], queryFn: () => api<{ items: CardItem[] }>("/saved") });
  return (
    <main className="mx-auto max-w-6xl px-4 py-10">
      <h1 className="font-display text-3xl font-bold">সেভ করা পণ্য</h1>
      {isLoading ? <Spinner /> : data?.items.length === 0 ? <p className="mt-4 text-muted-foreground">এখনো কিছু সেভ করেননি।</p> : null}
      <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">{data?.items.map((l) => <ListingCard key={l.id} l={l} />)}</div>
    </main>
  );
}
