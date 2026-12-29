import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { api } from "../lib/api";
import { useAuth } from "../lib/auth";
import { useUniversities } from "../lib/universities";
import { Button, Card, Field, Input, PasswordInput, Select } from "../components/ui";

type Mode = "signin" | "signup" | "forgot";

export function AuthPage() {
  const nav = useNavigate();
  const { session, signIn } = useAuth();
  const [mode, setMode] = useState<Mode>("signin");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const unis = useUniversities();
  const [f, setF] = useState({ email: "", password: "", confirm_password: "", full_name: "", phone: "", university: "", consent: false });
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: k === "consent" ? (e.target as HTMLInputElement).checked : e.target.value });

  useEffect(() => { if (session) nav("/", { replace: true }); }, [session, nav]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (mode === "signup") {
      if (f.password !== f.confirm_password) return toast.error("The two passwords don't match.");
      if (!f.consent) return toast.error("Please accept the phone sharing consent.");
    }
    setBusy(true);
    try {
      if (mode === "forgot") { await api("/auth/forgot", { body: { email: f.email } }); setSent(true); }
      else if (mode === "signin") { const r = await api<{ token: string }>("/auth/login", { body: { email: f.email, password: f.password } }); signIn(r.token); }
      else {
        const r = await api<{ token: string }>("/auth/signup", { body: { full_name: f.full_name, phone: f.phone, university: f.university || unis.list[0]?.code, email: f.email, password: f.password, confirm_password: f.confirm_password, consent: true } });
        signIn(r.token);
        nav("/profile", { replace: true });
      }
    } catch (err) { toast.error((err as Error).message); }
    finally { setBusy(false); }
  }

  return (
    <div className="mx-auto max-w-md px-4 py-12">
      <h1 className="font-display text-3xl font-bold">Welcome to CampusBazar</h1>
      <p className="mt-2 text-muted-foreground">Only verified students, teachers and staff of a listed university can trade here. After creating your account, verify with your university email or your ID card.</p>

      {sent ? (
        <Card className="mt-8">
          <h2 className="font-semibold">Check your email</h2>
          <p className="mt-2 text-sm text-muted-foreground">If {f.email} has an account, we sent a link to set a new password. The link works for one hour.</p>
        </Card>
      ) : (
        <>
          {mode !== "forgot" && (
            <div className="mt-6 grid grid-cols-2 rounded-lg bg-muted p-1 text-sm font-medium">
              {(["signin", "signup"] as const).map((m) => (
                <button key={m} type="button" onClick={() => setMode(m)} className={"rounded-md py-1.5 " + (mode === m ? "bg-card shadow-sm" : "text-muted-foreground")}>{m === "signin" ? "Sign in" : "Create account"}</button>
              ))}
            </div>
          )}

          <form onSubmit={submit} className="mt-4 space-y-4 rounded-xl border bg-card p-6">
            {mode === "forgot" && <p className="text-sm text-muted-foreground">Enter your email and we'll send you a link to set a new password.</p>}
            {mode === "signup" && (
              <>
                <Field label="Full name"><Input required value={f.full_name} onChange={set("full_name")} /></Field>
                <Field label="Your university">
                  <Select required value={f.university || unis.list[0]?.code || ""} onChange={set("university")}>{unis.list.map((u) => <option key={u.code} value={u.code}>{u.name}</option>)}</Select>
                </Field>
                <Field label="WhatsApp / mobile number"><Input required placeholder="01XXXXXXXXX" value={f.phone} onChange={set("phone")} /></Field>
              </>
            )}
            <Field label="Email"><Input type="email" required value={f.email} onChange={set("email")} /></Field>
            {mode !== "forgot" && <Field label="Password" hint={mode === "signup" ? "At least 8 characters" : undefined}><PasswordInput required minLength={mode === "signup" ? 8 : undefined} autoComplete={mode === "signup" ? "new-password" : "current-password"} value={f.password} onChange={set("password")} /></Field>}
            {mode === "signup" && <Field label="Confirm password"><PasswordInput required minLength={8} autoComplete="new-password" value={f.confirm_password} onChange={set("confirm_password")} /></Field>}
            {mode === "signup" && (
              <label className="flex gap-3 rounded-lg border border-accent bg-accent/20 p-3 text-sm">
                <input type="checkbox" checked={f.consent} onChange={set("consent")} className="mt-1" />
                <span>I understand my <b>phone number will be shared with fellow verified members of my institution</b> so we can transact directly. It stays hidden from other campuses and the public.</span>
              </label>
            )}
            <Button className="w-full" disabled={busy}>{mode === "signin" ? "Sign in" : mode === "signup" ? "Create account" : "Send reset link"}</Button>
            {mode === "signin" && <button type="button" onClick={() => setMode("forgot")} className="block w-full text-center text-sm text-primary underline">Forgot password?</button>}
            {mode === "forgot" && <button type="button" onClick={() => setMode("signin")} className="block w-full text-center text-sm text-primary underline">Back to sign in</button>}
          </form>
        </>
      )}
    </div>
  );
}

export function ResetPassword() {
  const nav = useNavigate();
  const [sp] = useSearchParams();
  const token = sp.get("token") ?? "";
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (pw !== pw2) return toast.error("The two passwords don't match.");
    setBusy(true);
    try {
      await api("/auth/reset", { body: { token, password: pw, confirm_password: pw2 } });
      toast.success("Password changed. Please sign in.");
      nav("/auth", { replace: true });
    } catch (err) { toast.error((err as Error).message); }
    finally { setBusy(false); }
  }

  return (
    <div className="mx-auto max-w-md px-4 py-12">
      <h1 className="font-display text-3xl font-bold">Set a new password</h1>
      {!token ? (
        <p className="mt-4 text-muted-foreground">This link is invalid or expired. Go to the sign in page and choose "Forgot password?" again.</p>
      ) : (
        <form onSubmit={submit} className="mt-6 space-y-4 rounded-xl border bg-card p-6">
          <Field label="New password" hint="At least 8 characters"><PasswordInput required minLength={8} autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} /></Field>
          <Field label="Confirm new password"><PasswordInput required minLength={8} autoComplete="new-password" value={pw2} onChange={(e) => setPw2(e.target.value)} /></Field>
          <Button className="w-full" disabled={busy}>Save password</Button>
        </form>
      )}
    </div>
  );
}
