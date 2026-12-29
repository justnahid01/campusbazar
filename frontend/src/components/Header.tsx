import { useEffect, useRef, useState } from "react";
import { Link, Outlet, useNavigate } from "react-router-dom";
import { Heart, LogIn, LogOut, MoreVertical, Package, Plus, Shield, User } from "lucide-react";
import { useAuth } from "../lib/auth";
import { LinkButton, VerifiedBadge } from "./ui";

export function Layout() {
  return <div className="min-h-screen"><Header /><Outlet /></div>;
}

function Header() {
  const { session, me, signOut: doSignOut } = useAuth();
  const nav = useNavigate();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const close = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  function signOut() {
    setOpen(false);
    doSignOut();
    nav("/auth", { replace: true });
  }
  const item = "flex items-center gap-2 rounded-md px-3 py-2 text-sm hover:bg-muted";

  return (
    <header className="sticky top-0 z-30 border-b bg-background/90 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4">
        <Link to="/" className="flex items-center gap-2">
          <img src="/icon-192.png" alt="CampusBazar logo" width={40} height={40} className="h-10 w-10 object-contain" />
          <span className="font-display text-xl font-bold tracking-tight">CampusBazar</span>
        </Link>
        <nav className="flex items-center gap-2">
          {session ? (
            <>
              <LinkButton to="/sell" size="sm"><Plus className="h-4 w-4" /> Sell</LinkButton>
              <div className="relative" ref={ref}>
                <button aria-label="Menu" onClick={() => setOpen(!open)} className="grid h-9 w-9 place-items-center rounded-md hover:bg-muted"><MoreVertical className="h-5 w-5" /></button>
                {open && (
                  <div className="absolute right-0 mt-2 w-56 rounded-xl border bg-card p-1 shadow-lg" onClick={() => setOpen(false)}>
                    <div className="flex flex-col gap-1 px-3 py-2">
                      <span className="truncate text-sm font-semibold">{me?.profile.full_name || "My account"}</span>
                      {me && <VerifiedBadge status={me.profile.verification_status} />}
                    </div>
                    <div className="my-1 h-px bg-border" />
                    <Link className={item} to="/profile"><User className="h-4 w-4" />My profile</Link>
                    <Link className={item} to="/my-listings"><Package className="h-4 w-4" />My items</Link>
                    <Link className={item} to="/saved"><Heart className="h-4 w-4" />সেভ করা পণ্য</Link>
                    {me?.isAdmin && <Link className={item} to="/admin"><Shield className="h-4 w-4" />Admin</Link>}
                    <div className="my-1 h-px bg-border" />
                    <button className={item + " w-full text-destructive"} onClick={signOut}><LogOut className="h-4 w-4" />Sign out</button>
                  </div>
                )}
              </div>
            </>
          ) : (
            <LinkButton to="/auth" size="sm"><LogIn className="h-4 w-4" /> Sign in</LinkButton>
          )}
        </nav>
      </div>
    </header>
  );
}
