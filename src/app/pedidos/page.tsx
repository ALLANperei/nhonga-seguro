import Link from "next/link";
import { leafCategories } from "@/server/listings";
import { requestsQuery, searchRequests, REQ_PAGE, budgetText } from "@/server/requests";
import { currentUser } from "@/server/session";
import { ButtonLink, Card, inputCls } from "@/components/ui";
import { SearchBox } from "@/components/SearchBox";
import { Avatar } from "@/components/Avatar";
import { avatarOf } from "@/server/avatar";
import { formatMzn } from "@/lib/money";
import { timeAgo } from "@/lib/dates";

export const metadata = { title: "Pedidos de compra" };

export default async function Pedidos({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const raw = await searchParams;
  const one = (k: string) => (typeof raw[k] === "string" ? (raw[k] as string) : undefined);
  const p = requestsQuery.parse({ categoria: one("categoria"), q: one("q"), orcamento: one("orcamento"), pagina: one("pagina") });
  const [groups, { rows, total }, me] = await Promise.all([leafCategories(), searchRequests(p), currentUser()]);
  const pages = Math.max(1, Math.ceil(total / REQ_PAGE));
  const link = (x: Record<string, string | number | undefined>) => {
    const u = new URLSearchParams();
    for (const [k, v] of Object.entries({ ...p, ...x })) if (v !== undefined && v !== "" && !(k === "pagina" && v === 1)) u.set(k, String(v));
    return `/pedidos${u.toString() ? `?${u}` : ""}`;
  };
  return (
    <main className="mx-auto flex max-w-5xl flex-col gap-6 px-5 py-10">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-brand-bright">Pedidos de compra</p>
          <h1 className="text-4xl font-extrabold tracking-tight">Quem procura o quê</h1>
          <p className="mt-1 max-w-2xl text-sm text-muted">Compradores dizem o que procuram e quanto querem pagar. Tem o que pedem? Proponha uma Nhonga: o pagamento fica protegido até à entrega.</p>
        </div>
        {!me?.isAdmin && <ButtonLink href="/pedidos/novo" className="px-6">PUBLICAR PEDIDO</ButtonLink>}
      </div>
      <SearchBox action="/pedidos" scope="pedidos" placeholder="Pesquisar pedidos (ex.: página de Instagram, logotipo…)" defaultValue={p.q} hidden={{ categoria: p.categoria, orcamento: p.orcamento }} />
      <form action="/pedidos" className="grid gap-3 sm:grid-cols-[1fr_1fr_auto]">
        {p.q && <input type="hidden" name="q" value={p.q} />}
        <select name="categoria" defaultValue={p.categoria ?? ""} aria-label="Categoria" className={inputCls}>
          <option value="">Todas as categorias</option>
          {groups.map((g) => <optgroup key={g.id} label={g.name}><option value={g.slug}>Tudo em {g.name}</option>{g.children.map((c) => <option key={c.id} value={c.slug}>{c.name}</option>)}</optgroup>)}
        </select>
        <input name="orcamento" inputMode="numeric" defaultValue={p.orcamento} placeholder="O meu preço (MT): mostrar pedidos que aceitam" aria-label="O meu preço em MT" className={inputCls} />
        <button className="press min-h-11 rounded-(--radius-control) bg-brand px-6 font-bold text-on-brand hover:bg-brand-bright">Filtrar</button>
      </form>
      <p className="text-sm text-muted">{total} pedido{total === 1 ? "" : "s"} em aberto</p>
      {rows.length === 0 ? (
        <Card className="p-10 text-center"><p className="text-lg font-bold">Ainda não há pedidos aqui.</p><p className="mt-2 text-muted">Seja o primeiro a dizer o que procura.</p></Card>
      ) : (
        <ul className="flex flex-col gap-3">
          {rows.map((r) => (
            <li key={r.id}>
              <Link href={`/pedidos/${r.id}`} className="press flex flex-col gap-2 rounded-(--radius-card) border border-line bg-ink-900 p-5 text-white hover:border-line-strong">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between sm:gap-3">
                  <span className="min-w-0 text-lg font-bold leading-snug break-words sm:flex-1">{r.title}</span>
                  <span className="self-start whitespace-nowrap rounded-full border border-ok/30 bg-ok/10 px-3 py-1 text-sm font-extrabold text-ok">{budgetText(r.min, r.max, formatMzn)}</span>
                </div>
                <p className="line-clamp-2 text-sm text-snow">{r.description}</p>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
                  <span className="font-semibold text-snow">{r.category}</span>
                  <span className="flex items-center gap-1.5"><Avatar {...avatarOf({ id: r.buyerId, displayName: r.buyer, avatarVersion: r.buyerAv, email: r.buyerEmail, googleSub: r.buyerSub })} size={18} />{r.buyer}</span>
                  <span>{r.views} visualizações</span><span>{timeAgo(r.createdAt)}</span>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {pages > 1 && (
        <nav aria-label="Páginas" className="flex items-center justify-center gap-3 text-sm">
          {p.pagina > 1 && <Link href={link({ pagina: p.pagina - 1 })} className="font-semibold">← Anterior</Link>}
          <span className="text-muted">Página {p.pagina} de {pages}</span>
          {p.pagina < pages && <Link href={link({ pagina: p.pagina + 1 })} className="font-semibold">Seguinte →</Link>}
        </nav>
      )}
    </main>
  );
}
