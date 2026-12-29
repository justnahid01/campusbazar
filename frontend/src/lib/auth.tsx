import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api, getToken, setToken, setUnauthorizedHandler } from "./api";

export type Me = {
  email: string; isAdmin: boolean; isOwner: boolean;
  profile: {
    id: string; full_name: string; phone: string; university: string; department: string; session: string; semester: string;
    member_role: "student" | "teacher" | "staff"; verification_status: "unverified" | "pending" | "verified" | "rejected";
    ever_verified: boolean; consent_accepted_at: string | null; review_note: string | null; has_id_card: boolean; banned: boolean;
  };
  requests: { id: string; kind: string; full_name: string; phone: string; department: string; session: string; semester: string; status: string; admin_note: string | null; created_at: string }[];
};

/** Who is logged in, read from the token (the server re-checks it on every request anyway). */
function userIdFrom(token: string | null): string | null {
  if (!token) return null;
  try {
    const part = token.split(".")[1];
    if (!part) return null;
    const json = JSON.parse(atob(part.replace(/-/g, "+").replace(/_/g, "/"))) as { sub?: string; exp?: number };
    if (!json.sub || (json.exp && json.exp * 1000 < Date.now())) return null;
    return json.sub;
  } catch { return null; }
}

type Ctx = {
  session: { user: { id: string } } | null; loading: boolean;
  me: Me | undefined; meLoading: boolean; meError: Error | null; retryMe: () => void; verified: boolean;
  signIn: (token: string) => void; signOut: () => void;
};
const AuthCtx = createContext<Ctx>({ session: null, loading: false, me: undefined, meLoading: false, meError: null, retryMe: () => {}, verified: false, signIn: () => {}, signOut: () => {} });
export const useAuth = () => useContext(AuthCtx);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [uid, setUid] = useState<string | null>(() => userIdFrom(getToken()));
  const qc = useQueryClient();

  const signOut = useCallback(() => { setToken(null); setUid(null); qc.clear(); }, [qc]);
  const signIn = useCallback((token: string) => { qc.clear(); setToken(token); setUid(userIdFrom(token)); }, [qc]);
  useEffect(() => { setUnauthorizedHandler(signOut); }, [signOut]);
  // log out in other tabs too
  useEffect(() => {
    const on = (e: StorageEvent) => { if (e.key === "cb_token") { qc.clear(); setUid(userIdFrom(e.newValue)); } };
    window.addEventListener("storage", on);
    return () => window.removeEventListener("storage", on);
  }, [qc]);

  const { data: me, isLoading: meLoading, error: meError, refetch } = useQuery({ queryKey: ["me", uid], enabled: !!uid, queryFn: () => api<Me>("/me") });
  const session = useMemo(() => (uid ? { user: { id: uid } } : null), [uid]);
  return (
    <AuthCtx.Provider value={{ session, loading: false, me, meLoading, meError: (meError as Error | null) ?? null, retryMe: () => { void refetch(); }, verified: me?.profile.verification_status === "verified", signIn, signOut }}>
      {children}
    </AuthCtx.Provider>
  );
}
