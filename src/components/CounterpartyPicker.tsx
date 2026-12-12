"use client";
import { useEffect, useRef, useState } from "react";

type U = { label: string; sub: string; href: string; avatar?: string | null };

/**
 * Escolher a outra parte, como no checkout do Swapd: caixa "Tu" + caixa "Outra parte".
 * Ao escrever uma letra aparece logo a lista de utilizadores (foto, @utilizador e nome).
 */
export type Picked = { username: string; name: string; avatar?: string | null };
export function CounterpartyPicker({ me, defaultValue, initial, error, onChange, locked }: {
  me: string; defaultValue?: string; initial?: Picked | null; error?: string; onChange?: (p: Picked | null) => void; locked?: boolean;
}) {
  const [sel, setSelState] = useState<Picked | null>(initial ?? (defaultValue ? { username: defaultValue.replace(/^@/, ""), name: "" } : null));
  const setSel = (p: Picked | null) => { setSelState(p); onChange?.(p); };
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [items, setItems] = useState<U[]>([]);
  const [active, setActive] = useState(0);
  const [loading, setLoading] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const seq = useRef(0);

  useEffect(() => { if (open) setTimeout(() => input.current?.focus(), 0); }, [open]);
  useEffect(() => {
    const close = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);
  useEffect(() => {
    const t = q.trim().replace(/^@/, "");
    if (!t) { setItems([]); return; }
    const n = ++seq.current;
    setLoading(true);
    const h = setTimeout(async () => {
      try {
        const r = await fetch(`/api/sugestoes?tipo=utilizadores&limite=20&q=${encodeURIComponent(t)}`);
        const j = (await r.json()) as { items: U[] };
        if (n === seq.current) { setItems(j.items.filter((i) => i.href !== `/u/${me}`)); setActive(0); setLoading(false); }
      } catch { setLoading(false); }
    }, 120);
    return () => clearTimeout(h);
  }, [q, me]);

  const pick = (u: U) => {
    setSel({ username: u.href.replace("/u/", ""), name: u.label, avatar: u.avatar });
    setOpen(false); setQ("");
  };
  const Av = ({ src, name, size = 32 }: { src?: string | null; name: string; size?: number }) => src
    // eslint-disable-next-line @next/next/no-img-element
    ? <img src={src} alt="" style={{ width: size, height: size }} className="shrink-0 rounded-md object-cover" />
    : <span style={{ width: size, height: size }} className="flex shrink-0 items-center justify-center rounded-md bg-[#3B0710] text-sm font-bold text-on-brand">{(name || "?").slice(0, 1).toUpperCase()}</span>;

  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <input type="hidden" name="counterpart" value={sel ? `@${sel.username}` : ""} />
      <div className="rounded-(--radius-card) border border-line bg-ink-900 p-4">
        <p className="mb-3 text-xs font-bold uppercase tracking-[0.14em] text-muted">Tu</p>
        <div className="flex min-h-14 items-center justify-center rounded-(--radius-control) border border-line bg-ink-950 px-4 text-lg font-semibold text-white">{me}</div>
      </div>
      <div ref={box} className="relative rounded-(--radius-card) border border-line bg-ink-900 p-4">
        <p className="mb-3 text-xs font-bold uppercase tracking-[0.14em] text-muted">Outra parte</p>
        <button type="button" disabled={locked} onClick={() => setOpen((o) => !o)} aria-haspopup="listbox" aria-expanded={open}
          className={`flex min-h-14 w-full items-center gap-3 rounded-(--radius-control) border bg-ink-950 px-4 text-left text-lg ${open || error ? "border-brand-bright" : "border-line hover:border-line-strong"}`}>
          {sel ? (
            <>
              <Av src={sel.avatar} name={sel.name || sel.username} size={30} />
              <span className="min-w-0 flex-1 truncate font-semibold text-white">{sel.username}{sel.name && <span className="ml-2 text-sm font-normal text-muted">{sel.name}</span>}</span>
              {!locked && <span role="button" tabIndex={0} aria-label="Tirar a outra parte" onClick={(e) => { e.stopPropagation(); setSel(null); }} className="text-2xl leading-none text-muted hover:text-white">×</span>}
            </>
          ) : (
            <><span className="flex-1 text-snow">Selecionar…</span><span className="text-2xl leading-none text-snow">+</span></>
          )}
        </button>
        {open && (
          <div className="absolute inset-x-0 top-[calc(100%-8px)] z-30 overflow-hidden rounded-(--radius-card) border border-line bg-ink-900 shadow-(--shadow-sheet) sm:-right-4 sm:left-4">
            <input ref={input} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Escreva um nome…" aria-label="Procurar utilizador"
              onKeyDown={(e) => {
                if (e.key === "ArrowDown") { e.preventDefault(); setActive((a) => Math.min(a + 1, items.length - 1)); }
                else if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)); }
                else if (e.key === "Enter") { e.preventDefault(); if (items[active]) pick(items[active]); }
                else if (e.key === "Escape") setOpen(false);
              }}
              className="h-14 w-full border-b border-line bg-transparent px-5 text-lg text-white placeholder:text-muted focus:outline-none" />
            <ul role="listbox" className="max-h-80 overflow-y-auto py-1">
              {!q.trim() && <li className="px-5 py-3 text-sm text-muted">Escreva uma letra para ver os utilizadores.</li>}
              {q.trim() && !loading && items.length === 0 && <li className="px-5 py-3 text-sm text-muted">Ninguém encontrado. Deixe vazio para enviar um link de convite.</li>}
              {items.map((u, i) => (
                <li key={u.href} role="option" aria-selected={i === active} onMouseEnter={() => setActive(i)} onMouseDown={(e) => { e.preventDefault(); pick(u); }}
                  className={`flex cursor-pointer items-center gap-3 px-5 py-3 ${i === active ? "bg-ink-800" : ""}`}>
                  <Av src={u.avatar} name={u.label} />
                  <span className="truncate text-lg font-bold text-white">{u.href.replace("/u/", "")}</span>
                  <span className="truncate text-muted">{u.label}</span>
                  {u.sub.includes("verificado") && <span title="Vendedor verificado" className="text-ok">✓</span>}
                </li>
              ))}
            </ul>
          </div>
        )}
        {error && <p className="mt-2 text-[13px] text-danger" role="alert">{error}</p>}
        {!sel && !error && <p className="mt-2 text-xs text-muted">Se deixar vazio, recebe um link de convite para enviar por WhatsApp.</p>}
        {locked && <p className="mt-2 text-xs text-muted">Definida pelo anúncio ou pedido que escolheu.</p>}
      </div>
    </div>
  );
}
