import Link from "next/link";
import { SearchBox } from "@/components/SearchBox";
import { Card } from "@/components/ui";
import { suggest } from "@/server/suggest";

export const metadata = { title: "Pesquisar" };

const TYPE = { anuncio: "Anúncios", utilizador: "Utilizadores", pedido: "Pedidos de compra", categoria: "Categorias" } as const;

/** Pesquisa geral: anúncios, pedidos, utilizadores e categorias de uma só vez. */
export default async function Pesquisa({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const q = ((await searchParams).q ?? "").trim().slice(0, 60);
  const items = q ? await suggest(q, "tudo", 24) : [];
  const groups = (Object.keys(TYPE) as (keyof typeof TYPE)[]).map((t) => ({ t, list: items.filter((i) => i.type === t) })).filter((g) => g.list.length);
  return (
    <main className="mx-auto flex max-w-3xl flex-col gap-6 px-5 py-10">
      <h1 className="text-3xl font-extrabold tracking-tight">Pesquisar na Nhonga</h1>
      <SearchBox action="/pesquisa" scope="tudo" placeholder="Anúncios, pedidos, pessoas ou categorias" defaultValue={q} autoFocus big />
      {q && groups.length === 0 && <Card className="p-8 text-center text-muted">Nada encontrado para &ldquo;{q}&rdquo;.</Card>}
      {groups.map((g) => (
        <section key={g.t} className="flex flex-col gap-2">
          <div className="flex items-center justify-between"><h2 className="font-bold">{TYPE[g.t]}</h2>
            {g.t === "anuncio" && <Link href={`/marketplace?q=${encodeURIComponent(q)}`} className="text-sm font-bold text-brand-bright">Ver todos →</Link>}
            {g.t === "pedido" && <Link href={`/pedidos?q=${encodeURIComponent(q)}`} className="text-sm font-bold text-brand-bright">Ver todos →</Link>}
            {g.t === "utilizador" && <Link href={`/utilizadores?q=${encodeURIComponent(q)}`} className="text-sm font-bold text-brand-bright">Ver todos →</Link>}
          </div>
          <ul className="flex flex-col divide-y divide-line overflow-hidden rounded-xl border border-line bg-ink-900">
            {g.list.map((i) => (
              <li key={i.href}><Link href={i.href} className="flex items-center gap-3 px-4 py-3 text-white hover:bg-ink-800">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {i.type === "utilizador" && (i.avatar ? <img src={i.avatar} alt="" className="size-9 rounded-full object-cover" /> : <span className="flex size-9 items-center justify-center rounded-full bg-[#3B0710] text-sm font-bold text-on-brand">{i.label.slice(0, 1).toUpperCase()}</span>)}
                <span className="min-w-0"><span className="block truncate font-semibold">{i.label}</span><span className="block truncate text-xs text-muted">{i.sub}</span></span>
              </Link></li>
            ))}
          </ul>
        </section>
      ))}
      {!q && (
        <div className="grid gap-3 sm:grid-cols-3">
          {[["/marketplace", "Anúncios", "Tudo o que está à venda"], ["/pedidos", "Pedidos de compra", "O que as pessoas procuram"], ["/utilizadores", "Utilizadores", "Vendedores e compradores"]].map(([h, t, d]) => (
            <Link key={h} href={h} className="press rounded-xl border border-line bg-ink-900 p-4 text-white hover:border-line-strong"><b>{t}</b><span className="mt-1 block text-xs text-muted">{d}</span></Link>
          ))}
        </div>
      )}
    </main>
  );
}
