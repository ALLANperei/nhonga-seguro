import type { ComponentProps, ReactNode } from "react";
import Link from "next/link";

type Variant = "primary" | "secondary" | "ghost";
const variants: Record<Variant, string> = {
  primary: "bg-brand text-on-brand border-brand hover:bg-brand-bright hover:border-brand-bright",
  secondary: "bg-ink-800 text-white border-line hover:bg-ink-700",
  ghost: "bg-transparent text-snow border-transparent hover:bg-ink-800",
};
const base = "press inline-flex min-h-11 items-center justify-center gap-2 rounded-(--radius-control) border px-5 py-3 text-[15px] font-bold tracking-[0.01em] disabled:opacity-60 disabled:pointer-events-none";

export function Button({ variant = "primary", className = "", ...p }: ComponentProps<"button"> & { variant?: Variant }) {
  return <button className={`${base} ${variants[variant]} ${className}`} {...p} />;
}

export function ButtonLink({ variant = "primary", className = "", ...p }: ComponentProps<typeof Link> & { variant?: Variant }) {
  return <Link className={`${base} ${variants[variant]} ${className}`} {...p} />;
}

export function Field({ label, error, hint, children, htmlFor }: { label: string; error?: string; hint?: string; children: ReactNode; htmlFor: string }) {
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={htmlFor} className="text-[13px] font-semibold text-snow">{label}</label>
      {children}
      {error ? <p id={`${htmlFor}-erro`} className="text-[13px] text-danger" role="alert">{error}</p>
        : hint ? <p className="text-[12px] text-muted">{hint}</p> : null}
    </div>
  );
}

export const inputCls = "h-[50px] w-full min-w-0 rounded-(--radius-control) border border-line bg-ink-900 px-3.5 text-base text-white placeholder:text-zinc-500 transition-colors duration-150 focus:border-brand-bright focus:outline-none focus:ring-[3px] focus:ring-brand/20 aria-[invalid=true]:border-danger";

export function Alert({ kind = "error", children }: { kind?: "error" | "ok" | "info"; children: ReactNode }) {
  const c = { error: "border-danger/30 bg-danger/10 text-danger", ok: "border-ok/30 bg-ok/10 text-ok", info: "border-line bg-ink-800 text-snow" }[kind];
  return <div role={kind === "error" ? "alert" : "status"} className={`rounded-xl border px-4 py-3 text-sm ${c}`}>{children}</div>;
}

const pillColors = {
  pending: "text-pending bg-pending/10 border-pending/20",
  info: "text-info bg-info/10 border-info/20",
  ok: "text-ok bg-ok/10 border-ok/20",
  danger: "text-danger bg-danger/10 border-danger/20",
  muted: "text-muted bg-white/5 border-white/10",
};
export function Pill({ tone, children }: { tone: keyof typeof pillColors; children: ReactNode }) {
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1 text-xs font-bold ${pillColors[tone]}`}>
      <span className="size-1.5 rounded-full bg-current" aria-hidden="true" />{children}
    </span>
  );
}

export function Card({ className = "", ...p }: ComponentProps<"div">) {
  return <div className={`rounded-(--radius-card) border border-line bg-ink-900 ${className}`} {...p} />;
}

export function AuthShell({ title, subtitle, children }: { title: string; subtitle?: string; children: ReactNode }) {
  return (
    <main className="mx-auto flex w-full max-w-md flex-col gap-6 px-5 py-12 sm:py-16">
      <div>
        <h1 className="text-3xl font-extrabold tracking-tight">{title}</h1>
        {subtitle && <p className="mt-2 text-[15px] leading-relaxed text-muted">{subtitle}</p>}
      </div>
      {children}
    </main>
  );
}
