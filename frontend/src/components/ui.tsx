import clsx from "clsx";
import { useState, type ButtonHTMLAttributes, InputHTMLAttributes, ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes } from "react";
import { Link, type LinkProps } from "react-router-dom";
import { BadgeCheck, Clock, Eye, EyeOff, ShieldQuestion, XCircle } from "lucide-react";

const base = "inline-flex items-center justify-center gap-2 rounded-md text-sm font-medium transition disabled:opacity-50 disabled:pointer-events-none";
const variants = {
  primary: "bg-primary text-primary-foreground hover:bg-primary/90",
  outline: "border bg-card hover:bg-muted",
  ghost: "hover:bg-muted",
  destructive: "bg-destructive text-destructive-foreground hover:bg-destructive/90",
  verified: "bg-verified text-verified-foreground hover:bg-verified/90",
};
const sizes = { md: "h-10 px-4", sm: "h-8 px-3 text-xs", lg: "h-11 px-6 text-base" };
type BV = { variant?: keyof typeof variants; size?: keyof typeof sizes };
const cls = ({ variant = "primary", size = "md" }: BV, extra?: string) => clsx(base, variants[variant], sizes[size], extra);

export function Button({ variant, size, className, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & BV) {
  return <button className={cls({ variant, size }, className)} {...p} />;
}
export function LinkButton({ variant, size, className, ...p }: LinkProps & BV) {
  return <Link className={cls({ variant, size }, className)} {...p} />;
}
export function ExtButton({ variant, size, className, ...p }: React.AnchorHTMLAttributes<HTMLAnchorElement> & BV) {
  return <a className={cls({ variant, size }, className)} {...p} />;
}

const field = "w-full rounded-md border bg-card px-3 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 disabled:opacity-60";
export const Input = ({ className, ...p }: InputHTMLAttributes<HTMLInputElement>) => <input className={clsx(field, "h-10", className)} {...p} />;
/** Password box with an eye button to show / hide what was typed. */
export function PasswordInput({ className, ...p }: Omit<InputHTMLAttributes<HTMLInputElement>, "type">) {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <input className={clsx(field, "h-10 pr-10", className)} type={show ? "text" : "password"} {...p} />
      <button type="button" tabIndex={-1} aria-label={show ? "Hide password" : "Show password"} onClick={() => setShow(!show)} className="absolute right-0 top-0 grid h-10 w-10 place-items-center text-muted-foreground hover:text-foreground">
        {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
      </button>
    </div>
  );
}
export const Select = ({ className, ...p }: SelectHTMLAttributes<HTMLSelectElement>) => <select className={clsx(field, "h-10", className)} {...p} />;
export const Textarea = ({ className, ...p }: TextareaHTMLAttributes<HTMLTextAreaElement>) => <textarea className={clsx(field, "py-2", className)} {...p} />;

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block space-y-1.5">
      <span className="text-sm font-medium">{label}</span>
      {children}
      {hint && <span className="block text-xs text-muted-foreground">{hint}</span>}
    </label>
  );
}

export function Card({ className, ...p }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={clsx("rounded-xl border bg-card p-5", className)} {...p} />;
}

export function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" onClick={onClick} className={clsx("shrink-0 whitespace-nowrap rounded-full border px-3 py-1.5 text-sm font-medium transition", on ? "border-primary bg-primary text-primary-foreground" : "bg-card hover:border-primary")}>
      {children}
    </button>
  );
}

export function Pill({ className, children }: { className?: string; children: ReactNode }) {
  return <span className={clsx("inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold", className)}>{children}</span>;
}

export function VerifiedBadge({ status }: { status: string }) {
  if (status === "verified") return <Pill className="bg-verified text-verified-foreground"><BadgeCheck className="h-3.5 w-3.5" /> Verified</Pill>;
  if (status === "pending") return <Pill className="bg-pending text-pending-foreground"><Clock className="h-3.5 w-3.5" /> Pending review</Pill>;
  if (status === "rejected") return <Pill className="bg-destructive text-destructive-foreground"><XCircle className="h-3.5 w-3.5" /> Not approved</Pill>;
  return <Pill className="bg-muted text-muted-foreground"><ShieldQuestion className="h-3.5 w-3.5" /> Not verified</Pill>;
}

export function Spinner() { return <p className="py-10 text-center text-muted-foreground">Loading…</p>; }
export function Empty({ children }: { children: ReactNode }) { return <div className="rounded-xl border border-dashed p-8 text-center text-muted-foreground">{children}</div>; }
