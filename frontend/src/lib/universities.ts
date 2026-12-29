import { useQuery } from "@tanstack/react-query";
import { api } from "./api";

export type Uni = { code: string; name: string; email_domains: string[]; departments: string[]; pickup_spots: string[] };

/** Universities the owner has switched on. Loaded once and shared by every page. */
export function useUniversities() {
  const q = useQuery({ queryKey: ["universities"], queryFn: () => api<{ items: Uni[] }>("/universities"), staleTime: 5 * 60_000 });
  const list = q.data?.items ?? [];
  return { list, loading: q.isLoading, find: (code: string | undefined | null) => list.find((u) => u.code === code), name: (code: string) => list.find((u) => u.code === code)?.name ?? code };
}
