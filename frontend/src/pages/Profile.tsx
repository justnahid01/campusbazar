import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Upload } from "lucide-react";
import { api, setToken } from "../lib/api";
import { useAuth, type Me } from "../lib/auth";
import { compressImage } from "../lib/image";
import { Button, Card, Field, Input, PasswordInput, Select, Spinner, VerifiedBadge } from "../components/ui";
import { useUniversities } from "../lib/universities";

export function ProfilePage() {
  const { me, meLoading, meError, retryMe, signIn } = useAuth();
  const [editing, setEditing] = useState(false);
  const unis = useUniversities();
  if (meError && !me) return <main className="mx-auto max-w-3xl px-4 py-10 text-center"><p className="text-destructive">{meError.message}</p><Button className="mt-4" onClick={retryMe}>Try again</Button></main>;
  if (meLoading || !me) return <main className="mx-auto max-w-3xl px-4 py-10"><Spinner /></main>;
  const p = me.profile;
  const pendingUpdate = p.verification_status === "verified" && me.requests.find((r) => r.status === "pending");

  return (
    <main className="mx-auto max-w-3xl space-y-6 px-4 py-10">
      {p.verification_status === "unverified" ? (
        <Card className="p-6">
          <h1 className="font-display text-2xl font-bold">Get verified</h1>
          <p className="mb-5 mt-1 text-muted-foreground">Choose how you want to verify.</p>
          <VerifyChoice me={me} />
        </Card>
      ) : (
        <>
          <Card className="p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h1 className="font-display text-2xl font-bold">{p.full_name}</h1>
                <p className="text-sm capitalize text-muted-foreground">{p.member_role} · {p.phone}</p>
              </div>
              <VerifiedBadge status={p.verification_status} />
            </div>
            <dl className="mt-6 grid gap-4 sm:grid-cols-2">
              {[["University", unis.name(p.university)], ["Department", p.department], ["Session", p.session], ["Semester", p.semester]].map(([k, v]) => (
                <div key={k}><dt className="text-xs uppercase tracking-wide text-muted-foreground">{k}</dt><dd className="font-medium">{v || "—"}</dd></div>
              ))}
            </dl>
            {p.banned && <p className="mt-5 rounded-lg bg-destructive/10 p-3 text-sm">This account has been blocked by the admins. Contact them if you think this is a mistake.</p>}
            {pendingUpdate && <p className="mt-5 rounded-lg bg-pending/20 p-3 text-sm">Your update ({pendingUpdate.full_name}, {pendingUpdate.phone}, {pendingUpdate.department}) is waiting for review. Your current details stay active until it is approved.</p>}
            {p.verification_status === "pending" && <p className="mt-5 rounded-lg bg-pending/20 p-3 text-sm">Your details are waiting for admin review. Your badge appears once approved.</p>}
            {p.verification_status === "rejected" && <p className="mt-5 rounded-lg bg-destructive/10 p-3 text-sm">Not approved{p.review_note ? `: ${p.review_note}` : "."} Please update and resubmit.</p>}
            {!editing && !p.banned && <Button variant="outline" className="mt-5" onClick={() => setEditing(true)}>Update my details</Button>}
          </Card>
          {p.verification_status !== "verified" && !p.banned && (
            <Card className="p-6">
              <h2 className="font-display text-lg font-bold">Verify instantly with your university email</h2>
              <p className="mb-4 mt-1 text-sm text-muted-foreground">No need to wait for an admin.</p>
              <EmailVerify me={me} />
            </Card>
          )}
          {editing && (
            <Card className="p-6">
              <h2 className="mb-4 font-display text-xl font-bold">Update details</h2>
              <VerificationForm me={me} mode="update" onDone={() => setEditing(false)} />
              <Button variant="ghost" className="mt-2" onClick={() => setEditing(false)}>Cancel</Button>
            </Card>
          )}
          {me.requests.length > 0 && (
            <Card className="p-6">
              <h2 className="font-display text-lg font-bold">Review history</h2>
              <ul className="mt-3 divide-y text-sm">
                {me.requests.map((r) => (
                  <li key={r.id} className="flex justify-between gap-3 py-2">
                    <span>{r.kind === "initial" ? "Initial verification" : "Profile update"} · {r.department}, {r.session}, {r.semester}</span>
                    <span className="text-right text-muted-foreground"><span className="capitalize">{r.status}</span>{r.admin_note && r.status !== "approved" ? <span className="block text-xs">{r.admin_note}</span> : null}</span>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </>
      )}
      <ChangePassword onNewToken={signIn} />
    </main>
  );
}

function ChangePassword({ onNewToken }: { onNewToken: (t: string) => void }) {
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ current_password: "", password: "", confirm_password: "" });
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (f.password !== f.confirm_password) return toast.error("The two new passwords don't match.");
    setBusy(true);
    try {
      const r = await api<{ token: string }>("/auth/change-password", { body: f });
      setToken(r.token); onNewToken(r.token); // other devices are signed out, this one stays
      toast.success("Password changed");
      setF({ current_password: "", password: "", confirm_password: "" }); setOpen(false);
    } catch (err) { toast.error((err as Error).message); }
    finally { setBusy(false); }
  }
  return (
    <Card className="p-6">
      <h2 className="font-display text-lg font-bold">Password</h2>
      {!open ? <Button variant="outline" className="mt-3" onClick={() => setOpen(true)}>Change password</Button> : (
        <form onSubmit={submit} className="mt-3 space-y-4">
          <Field label="Current password"><PasswordInput required autoComplete="current-password" value={f.current_password} onChange={set("current_password")} /></Field>
          <Field label="New password" hint="At least 8 characters"><PasswordInput required minLength={8} autoComplete="new-password" value={f.password} onChange={set("password")} /></Field>
          <Field label="Confirm new password"><PasswordInput required minLength={8} autoComplete="new-password" value={f.confirm_password} onChange={set("confirm_password")} /></Field>
          <div className="flex gap-2"><Button disabled={busy}>Save password</Button><Button type="button" variant="ghost" onClick={() => setOpen(false)}>Cancel</Button></div>
        </form>
      )}
    </Card>
  );
}

function VerifyChoice({ me }: { me: Me }) {
  const [tab, setTab] = useState<"email" | "id">("email");
  return (
    <>
      <div className="mb-5 grid grid-cols-2 rounded-lg bg-muted p-1 text-sm font-medium">
        <button type="button" onClick={() => setTab("email")} className={"rounded-md py-1.5 " + (tab === "email" ? "bg-card shadow-sm" : "text-muted-foreground")}>University email (instant)</button>
        <button type="button" onClick={() => setTab("id")} className={"rounded-md py-1.5 " + (tab === "id" ? "bg-card shadow-sm" : "text-muted-foreground")}>ID card (admin checks)</button>
      </div>
      {tab === "email" ? <EmailVerify me={me} /> : <VerificationForm me={me} mode="initial" />}
    </>
  );
}

/** Step 1: enter the university email, we send a 6-digit code. Step 2: type the code. */
function EmailVerify({ me }: { me: Me }) {
  const qc = useQueryClient();
  const p = me.profile;
  const unis = useUniversities();
  const uni = unis.find(p.university);
  const [f, setF] = useState({ email: "", department: p.department, session: p.session, semester: p.semester, member_role: p.member_role as string });
  const [sentTo, setSentTo] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });
  if (!uni) return <Spinner />;
  if (!uni.email_domains.length) return <p className="text-sm text-muted-foreground">Email verification isn't available for {uni.name} yet. Please use the ID card option.</p>;

  async function send(e?: React.FormEvent) {
    e?.preventDefault();
    setBusy(true);
    try { await api("/me/student-email/send", { body: f }); setSentTo(f.email.trim().toLowerCase()); setCode(""); toast.success("Code sent. Check your university inbox (and spam)."); }
    catch (err) { toast.error((err as Error).message); }
    finally { setBusy(false); }
  }
  async function verify(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try { await api("/me/student-email/verify", { body: { code } }); toast.success("Verified!"); await qc.invalidateQueries({ queryKey: ["me"] }); }
    catch (err) { toast.error((err as Error).message); }
    finally { setBusy(false); }
  }

  if (sentTo) {
    return (
      <form onSubmit={verify} className="space-y-4">
        <p className="text-sm">We sent a 6-digit code to <b>{sentTo}</b>. It works for 10 minutes.</p>
        <Field label="Code"><Input required inputMode="numeric" pattern="\d{6}" maxLength={6} autoComplete="one-time-code" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} placeholder="123456" /></Field>
        <div className="flex flex-wrap gap-2">
          <Button disabled={busy || code.length !== 6}>Verify</Button>
          <Button type="button" variant="ghost" disabled={busy} onClick={() => void send()}>Send a new code</Button>
          <Button type="button" variant="ghost" onClick={() => setSentTo("")}>Change email</Button>
        </div>
      </form>
    );
  }
  return (
    <form onSubmit={send} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="University"><Input value={uni.name} disabled readOnly /></Field>
        <Field label="Role">
          <Select value={f.member_role} onChange={set("member_role")}><option value="student">Student</option><option value="teacher">Teacher</option><option value="staff">Staff</option></Select>
        </Field>
        <Field label="Department">
          {uni.departments.length ? <Select required value={f.department} onChange={set("department")}><option value="">Choose…</option>{uni.departments.map((d) => <option key={d} value={d}>{d}</option>)}</Select>
            : <Input required value={f.department} onChange={set("department")} />}
        </Field>
        <Field label="Session (optional)"><Input value={f.session} onChange={set("session")} placeholder="e.g. 2021-22" /></Field>
      </div>
      <Field label="Your university email" hint={`Must end with ${uni.email_domains.map((d) => "@" + d).join(" or ")}. Your login email stays the same.`}>
        <Input type="email" required value={f.email} onChange={set("email")} placeholder={`you@${uni.email_domains[0]}`} />
      </Field>
      <Button disabled={busy}>{busy ? "Sending…" : "Send me a code"}</Button>
    </form>
  );
}

function VerificationForm({ me, mode, onDone }: { me: Me; mode: "initial" | "update"; onDone?: () => void }) {
  const qc = useQueryClient();
  const p = me.profile;
  const unis = useUniversities();
  const uni = unis.find(p.university);
  const [f, setF] = useState({
    full_name: p.full_name, phone: p.phone,
    department: p.department, session: p.session, semester: p.semester, member_role: p.member_role,
  });
  const [file, setFile] = useState<File | null>(null);
  const [consent, setConsent] = useState(!!p.consent_accepted_at);
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!file && !p.has_id_card) return toast.error("Please upload a photo of your ID card.");
    if (!consent) return toast.error("Please accept the phone sharing consent.");
    setBusy(true);
    try {
      const body = new FormData();
      for (const [k, v] of Object.entries(f)) body.set(k, v);
      body.set("consent", String(consent));
      if (file) body.set("id_card", await compressImage(file, 1600, 0.85));
      await api("/me/verification", { method: "POST", body });
      toast.success("Submitted! An admin will review it shortly.");
      await qc.invalidateQueries({ queryKey: ["me"] });
      onDone?.();
    } catch (err) { toast.error((err as Error).message); }
    finally { setBusy(false); }
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      {mode === "update" && p.ever_verified && <div className="rounded-lg border border-pending bg-pending/20 p-3 text-sm">Your new details are sent to an admin. Until they approve, your current details and verified badge stay as they are. If they reject it, nothing changes.</div>}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Full name"><Input required value={f.full_name} onChange={set("full_name")} /></Field>
        <Field label="Phone number"><Input required value={f.phone} onChange={set("phone")} placeholder="01XXXXXXXXX" /></Field>
        <Field label="University"><Input value={uni?.name ?? p.university} disabled readOnly /></Field>
        <Field label="Role">
          <Select value={f.member_role} onChange={set("member_role")}>
            <option value="student">Student</option><option value="teacher">Teacher</option><option value="staff">Staff</option>
          </Select>
        </Field>
        <Field label="Department">{uni?.departments.length ? <Select required value={f.department} onChange={set("department")}><option value="">Choose…</option>{uni.departments.map((d) => <option key={d} value={d}>{d}</option>)}</Select> : <Input required value={f.department} onChange={set("department")} placeholder="e.g. CSE" />}</Field>
        <Field label="Session"><Input required value={f.session} onChange={set("session")} placeholder="e.g. 2021-22" /></Field>
        <Field label="Semester"><Input required value={f.semester} onChange={set("semester")} placeholder="e.g. 3rd year 1st semester" /></Field>
        <Field label={f.member_role === "student" ? "Student ID card photo" : "Institution ID card photo"}>
          <span className="flex h-10 cursor-pointer items-center gap-2 rounded-md border px-3 text-sm text-muted-foreground hover:border-primary">
            <Upload className="h-4 w-4" />
            <span className="truncate">{file ? file.name : p.has_id_card ? "Replace current photo" : "Choose image"}</span>
            <input type="file" accept="image/*" className="hidden" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
          </span>
        </Field>
      </div>
      {!p.consent_accepted_at && (
        <label className="flex gap-3 rounded-lg border border-accent bg-accent/20 p-3 text-sm">
          <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-1" />
          <span>I agree that my phone number will be shared with fellow verified members of my institution for direct transactions.</span>
        </label>
      )}
      <Button disabled={busy}>{busy ? "Submitting…" : mode === "initial" ? "Submit for verification" : "Submit update for review"}</Button>
    </form>
  );
}
