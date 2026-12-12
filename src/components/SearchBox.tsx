"use client";
import { useEffect, useId, useRef, useState } from "react";
import { useRouter } from "next/navigation";

type Item = { type: "anuncio" | "pedido" | "utilizador" | "categoria"; label: string; sub: string; href: string; avatar?: string | null };
type Scope = "tudo" | "anuncios" | "pedidos" | "utilizadores";

const TYPE: Record<Item["type"], string> = { anuncio: "Anúncio", pedido: "Pedido", utilizador: "Utilizador", categoria: "Categoria" };
const HKEY = (s: Scope) => `nhonga:pesquisas:${s}`;
const readH = (s: Scope): string[] => { try { return JSON.parse(localStorage.getItem(HKEY(s)) ?? "[]"); } catch { return []; } };
const saveH = (s: Scope, q: string) => { try { localStorage.setItem(HKEY(s), JSON.stringify([q, ...readH(s).filter((x) => x.toLowerCase() !== q.toLowerCase())].slice(0, 8))); } catch { /* sem armazenamento */ } };

/**
 * Caixa de pesquisa com sugestões enquanto escreve (como no Google) e histórico das últimas pesquisas.
 * Funciona sem JavaScript como um formulário normal (GET).
 */
export function SearchBox({ action, scope, placeholder, defaultValue = "", hidden = {}, autoFocus, big }: {
  action: string; scope: Scope; placeholder: string; defaultValue?: string; hidden?: Record<string, string | undefined>; autoFocus?: boolean; big?: boolean;
}) {
  const router = useRouter();
  const id = useId();
  const [q, setQ] = useState(defaultValue);
  const [items, setItems] = useState<Item[]>([]);
  const [history, setHistory] = useState<string[]>([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const box = useRef<HTMLDivElement>(null);
  const seq = useRef(0);

  useEffect(() => { setHistory(readH(scope)); }, [scope]);
  useEffect(() => {
    const term = q.trim();
    if (!term) { setItems([]); return; }
    const n = ++seq.current;
    const t = setTimeout(async () => {
      try {
        const r = await fetch(`/api/sugestoes?tipo=${scope}&q=${encodeURIComponent(term)}`);
        const j = (await r.json()) as { items: Item[] };
        if (n === seq.current) { setItems(j.items); setActive(-1); }
      } catch { /* sem rede */ }
    }, 140);
    return () => clearTimeout(t);
  }, [q, scope]);
  useEffect(() => {
    const close = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  const showHistory = !q.trim() && history.length > 0;
  const hist = q.trim() ? history.filter((h) => h.toLowerCase().startsWith(q.trim().toLowerCase()) && h.toLowerCase() !== q.trim().toLowerCase()).slice(0, 3) : history;
  const rows: ({ kind: "h"; text: string } | { kind: "s"; item: Item })[] = [...hist.map((text) => ({ kind: "h" as const, text })), ...items.map((item) => ({ kind: "s" as const, item }))];

  function go(term: string) {
    const t = term.trim();
    if (t) { saveH(scope, t); setHistory(readH(scope)); }
    const u = new URLSearchParams();
    for (const [k, v] of Object.entries(hidden)) if (v) u.set(k, v);
    if (t) u.set("q", t);
    setOpen(false);
    router.push(`${action}${u.toString() ? `?${u}` : ""}`);
  }
  function pick(i: number) {
    const r = rows[i];
    if (!r) return go(q);
    if (r.kind === "h") { setQ(r.text); return go(r.text); }
    if (q.trim()) saveH(scope, q.trim());
    setOpen(false);
    router.push(r.item.href);
  }

  return (
    <div ref={box} className="relative w-full" role="search">
      <form action={action} onSubmit={(e) => { e.preventDefault(); if (active >= 0) pick(active); else go(q); }} className="relative">
        {Object.entries(hidden).map(([k, v]) => v ? <input key={k} type="hidden" name={k} value={v} /> : null)}
        <svg className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-muted" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></svg>
        <input
          name="q" value={q} autoFocus={autoFocus} autoComplete="off" maxLength={80} placeholder={placeholder}
          role="combobox" aria-expanded={open && rows.length > 0} aria-controls={`${id}-lista`} aria-autocomplete="list"
          aria-activedescendant={active >= 0 ? `${id}-${active}` : undefined} aria-label={placeholder}
          onChange={(e) => { setQ(e.target.value); setOpen(true); }}
          onFocus={() => setOpen(true)}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") { e.preventDefault(); setOpen(true); setActive((a) => Math.min(a + 1, rows.length - 1)); }
            else if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => Math.max(a - 1, -1)); }
            else if (e.key === "Escape") setOpen(false);
          }}
          className={`w-full rounded-(--radius-control) border border-line bg-ink-900 pl-12 pr-28 text-base text-white placeholder:text-muted focus:border-brand-bright focus:outline-none focus:ring-[3px] focus:ring-brand/20 ${big ? "h-14 text-[17px]" : "h-[50px]"}`}
        />
        <button type="submit" className={`press absolute right-1.5 top-1/2 -translate-y-1/2 rounded-[10px] bg-brand px-4 font-bold text-on-brand hover:bg-brand-bright ${big ? "h-11" : "h-[38px]"} text-sm`}>Pesquisar</button>
      </form>
      {open && rows.length > 0 && (
        <ul id={`${id}-lista`} role="listbox" className="absolute inset-x-0 top-[calc(100%+6px)] z-30 max-h-[60vh] overflow-y-auto rounded-xl border border-line bg-ink-900 p-1.5 shadow-(--shadow-sheet)">
          {showHistory && <li className="flex items-center justify-between px-3 py-1.5 text-xs font-bold text-muted" role="presentation">Pesquisas recentes<button type="button" className="font-bold text-brand-bright" onClick={() => { try { localStorage.removeItem(HKEY(scope)); } catch {} setHistory([]); }}>Limpar</button></li>}
          {rows.map((r, i) => (
            <li key={i} id={`${id}-${i}`} role="option" aria-selected={i === active}
              onMouseDown={(e) => { e.preventDefault(); pick(i); }} onMouseEnter={() => setActive(i)}
              className={`flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2.5 ${i === active ? "bg-ink-800" : ""}`}>
              {r.kind === "h" ? (
                <>
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className="shrink-0 text-muted" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>
                  <span className="truncate text-white">{r.text}</span>
                </>
              ) : (
                <>
                  {r.item.type === "utilizador"
                    // eslint-disable-next-line @next/next/no-img-element
                    ? (r.item.avatar ? <img src={r.item.avatar} alt="" className="size-8 shrink-0 rounded-full object-cover" /> : <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-[#3B0710] text-xs font-bold text-on-brand">{r.item.label.slice(0, 1).toUpperCase()}</span>)
                    : <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className="shrink-0 text-muted" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></svg>}
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-white"><Highlight text={r.item.label} q={q} /></span>
                    <span className="block truncate text-xs text-muted">{r.item.sub}</span>
                  </span>
                  <span className="shrink-0 rounded-full border border-line px-2 py-0.5 text-[10px] font-bold uppercase text-muted">{TYPE[r.item.type]}</span>
                </>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Highlight({ text, q }: { text: string; q: string }) {
  const t = q.trim().replace(/^@/, "");
  const i = t ? text.toLowerCase().indexOf(t.toLowerCase()) : -1;
  if (i < 0) return <>{text}</>;
  return <>{text.slice(0, i)}<b className="text-brand-bright">{text.slice(i, i + t.length)}</b>{text.slice(i + t.length)}</>;
}
