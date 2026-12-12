import Link from "next/link";
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { ButtonLink, Card } from "@/components/ui";
import { leafCategories, marketplaceQuery, searchPublished } from "@/server/listings";
import { searchRequests, budgetText } from "@/server/requests";
import { reputationOf } from "@/server/reviews";
import { currentUser } from "@/server/session";
import { rihaEnabled } from "@/lib/env";
import { SearchBox } from "@/components/SearchBox";
import { ListingList } from "@/components/ListingList";
import { Avatar } from "@/components/Avatar";
import { Stars } from "@/components/Stars";
import { formatMzn } from "@/lib/money";
import { timeAgo } from "@/lib/dates";

export const dynamic = "force-dynamic";

export default async function Home() {
  const auto = rihaEnabled();
  const steps = [
    ["Combine", "Comprador e vendedor fecham o acordo numa sala privada: preço, prazo e o que é entregue, tudo por escrito."],
    ["Pague protegido", auto ? "Paga por M-Pesa, e-Mola ou BIM. A confirmação é automática e o dinheiro fica guardado pela Nhonga." : "Paga por M-Pesa ou e-Mola. A equipa confirma e o dinheiro fica guardado pela Nhonga."],
    ["Receba", "O vendedor entrega com provas. O comprador verifica com calma."],
    ["Liberte e avalie", "O comprador confirma, o vendedor recebe e os dois avaliam-se."],
  ];
  const [me, groups, featured, latest, reqs, stats, top] = await Promise.all([
    currentUser(),
    leafCategories(),
    searchPublished(marketplaceQuery.parse({ destaque: "1" })),
    searchPublished(marketplaceQuery.parse({})),
    searchRequests({ pagina: 1 }),
    db.execute<{ listings: number; done: number; sellers: number }>(sql`select
      (select count(*)::int from listings where status = 'published') as listings,
      (select count(*)::int from transactions where status = 'completed') as done,
      (select count(distinct seller_id)::int from listings where status = 'published') as sellers`),
    db.execute<{ id: string; name: string; username: string; av: number; email: string | null; sub: string | null; sales: number }>(sql`
      select u.id, u.display_name as name, u.username, u.avatar_version as av, u.email, u.google_sub as sub, count(t.id)::int as sales
      from users u join transactions t on t.seller_id = u.id and t.status = 'completed'
      where u.username is not null and u.status = 'active' group by u.id order by sales desc limit 6`),
  ]);
  const feat = featured.rows.length ? featured.rows.slice(0, 6) : latest.rows.slice(0, 6);
  const reps = await reputationOf([...feat, ...latest.rows].map((r) => r.sellerId).concat(top.rows.map((t) => t.id)));
  const s = stats.rows[0];
  return (
    <main>
      <section className="bg-[radial-gradient(60%_70%_at_50%_0%,var(--color-burgundy)_0%,var(--color-ink-950)_72%)]">
        <div className="mx-auto flex max-w-4xl flex-col items-center px-5 pb-14 pt-14 text-center sm:pt-20">
          <p className="mb-4 text-[13px] font-bold uppercase tracking-[0.14em] text-brand-bright">Negócios digitais protegidos · Moçambique</p>
          <h1 className="text-[clamp(36px,6.5vw,64px)] font-extrabold leading-[1.03] tracking-[-0.035em]">
            Compre e venda no digital<br /><span className="text-brand-bright">sem medo de burla.</span>
          </h1>
          <p className="mt-5 max-w-xl text-lg leading-relaxed text-snow">Páginas, contas, sites, domínios e serviços. O dinheiro fica com a Nhonga até o comprador confirmar a entrega.</p>
          <div className="mt-8 w-full max-w-2xl"><SearchBox action="/pesquisa" scope="tudo" placeholder="O que procura? Ex.: página de Instagram, logotipo, @vendedor" big /></div>
          <div className="mt-6 flex w-full max-w-md flex-col justify-center gap-3 sm:flex-row">
            {!me?.isAdmin && <ButtonLink href="/anuncios/novo" className="flex-1 px-8 py-4 text-base">VENDER</ButtonLink>}
            <ButtonLink href="/marketplace" variant="secondary" className="flex-1 px-8 py-4 text-base">COMPRAR</ButtonLink>
          </div>
          <dl className="mt-10 grid w-full max-w-xl grid-cols-3 gap-3 text-center">
            {[[s.listings, "anúncios"], [s.done, "Nhongas concluídas"], [s.sellers, "vendedores"]].map(([n, l]) => (
              <div key={String(l)} className="rounded-xl border border-line bg-ink-900/70 p-3"><dt className="sr-only">{l}</dt><dd className="text-2xl font-extrabold">{n}</dd><dd className="text-xs text-muted">{l}</dd></div>
            ))}
          </dl>
        </div>
      </section>

      <div className="mx-auto flex max-w-6xl flex-col gap-14 px-5 py-14">
        {feat.length > 0 && (
          <section className="flex flex-col gap-4">
            <div className="flex items-end justify-between gap-3"><h2 className="text-2xl font-extrabold tracking-tight">{featured.rows.length ? "Em destaque" : "Novidades"}</h2><Link href="/marketplace?vista=grelha" className="text-sm font-bold text-brand-bright">Ver tudo →</Link></div>
            <ListingList rows={feat} reps={reps} grid />
          </section>
        )}

        <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_360px]">
          <section className="flex min-w-0 flex-col gap-4">
            <div className="flex items-end justify-between gap-3"><h2 className="text-2xl font-extrabold tracking-tight">Últimos anúncios</h2><Link href="/marketplace" className="text-sm font-bold text-brand-bright">Marketplace →</Link></div>
            {latest.rows.length ? <ListingList rows={latest.rows.slice(0, 8)} reps={reps} /> : <Card className="p-8 text-center text-muted">Ainda não há anúncios. Seja o primeiro a vender!</Card>}
          </section>
          <div className="flex flex-col gap-10">
            <section className="flex flex-col gap-3">
              <div className="flex items-end justify-between gap-3"><h2 className="text-xl font-extrabold">Pedidos de compra</h2><Link href="/pedidos" className="text-sm font-bold text-brand-bright">Ver →</Link></div>
              {reqs.rows.length === 0 ? <Card className="p-5 text-sm text-muted">Procura algo? <Link href="/pedidos/novo" className="font-bold text-brand-bright">Publique um pedido</Link> e os vendedores contactam-no.</Card> : (
                <ul className="flex flex-col gap-2">
                  {reqs.rows.slice(0, 5).map((r) => (
                    <li key={r.id}><Link href={`/pedidos/${r.id}`} className="flex flex-col gap-1 rounded-xl border border-line bg-ink-900 p-3.5 text-white hover:border-line-strong">
                      <span className="line-clamp-2 font-semibold leading-snug">{r.title}</span>
                      <span className="flex justify-between gap-2 text-xs"><span className="font-bold text-ok">{budgetText(r.min, r.max, formatMzn)}</span><span className="text-muted">{timeAgo(r.createdAt)}</span></span>
                    </Link></li>
                  ))}
                </ul>
              )}
            </section>
            {top.rows.length > 0 && (
              <section className="flex flex-col gap-3">
                <h2 className="text-xl font-extrabold">Vendedores de confiança</h2>
                <ul className="flex flex-col gap-2">
                  {top.rows.map((u) => (
                    <li key={u.id}><Link href={`/u/${u.username}`} className="flex items-center gap-3 rounded-xl border border-line bg-ink-900 p-3 text-white hover:border-line-strong">
                      <Avatar name={u.name} src={u.av > 0 ? `/api/avatar/${u.id}?v=${u.av}` : null} size={38} />
                      <span className="min-w-0 flex-1"><span className="block truncate font-semibold">{u.name}</span><span className="text-xs text-muted">{u.sales} vendas</span></span>
                      <Stars value={reps.get(u.id)?.avg ?? null} size={12} label={false} />
                    </Link></li>
                  ))}
                </ul>
              </section>
            )}
          </div>
        </div>

        <section id="como-funciona" className="flex scroll-mt-24 flex-col gap-6">
          <div><p className="mb-2 text-[13px] font-bold uppercase tracking-[0.14em] text-brand-bright">Como funciona</p><h2 className="text-3xl font-extrabold tracking-tight">Quatro passos, tudo registado.</h2></div>
          <ol className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {steps.map(([t, d], i) => (
              <li key={t}><Card className="h-full p-6"><span className="text-[13px] font-extrabold text-brand-bright">0{i + 1}</span><h3 className="mt-2 text-lg font-bold">{t}</h3><p className="mt-2 text-[15px] leading-relaxed text-muted">{d}</p></Card></li>
            ))}
          </ol>
        </section>

        <section className="flex flex-col gap-5">
          <div className="flex items-end justify-between gap-3"><h2 className="text-3xl font-extrabold tracking-tight">Categorias</h2><Link href="/categorias" className="text-sm font-bold text-brand-bright">Todas →</Link></div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {groups.map((g) => (
              <Link key={g.id} href={`/marketplace?categoria=${g.slug}`}
                className="press flex min-h-36 flex-col justify-end gap-2 rounded-(--radius-card) border border-line bg-[linear-gradient(170deg,var(--color-burgundy)_0%,var(--color-ink-900)_70%)] p-5 text-white hover:border-line-strong">
                <span className="text-lg font-bold">{g.name}</span>
                <span className="line-clamp-2 text-xs leading-snug text-muted">{g.description ?? g.children.slice(0, 3).map((c) => c.name).join(", ")}</span>
              </Link>
            ))}
          </div>
        </section>
      </div>
    </main>
  );
}
