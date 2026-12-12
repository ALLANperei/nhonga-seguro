import Link from "next/link";
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { leafCategories } from "@/server/listings";

export const metadata = { title: "Categorias" };
export const dynamic = "force-dynamic";

export default async function Categorias() {
  const [groups, counts] = await Promise.all([
    leafCategories(),
    db.execute<{ id: number; listings: number; requests: number }>(sql`
      select c.id,
        (select count(*)::int from listings l where l.category_id = c.id and l.status = 'published') as listings,
        (select count(*)::int from purchase_requests r where r.category_id = c.id and r.status = 'open') as requests
      from categories c`),
  ]);
  const n = new Map(counts.rows.map((r) => [r.id, r]));
  const sum = (ids: number[], k: "listings" | "requests") => ids.reduce((a, id) => a + (n.get(id)?.[k] ?? 0), 0);
  return (
    <main className="mx-auto flex max-w-6xl flex-col gap-8 px-5 py-10">
      <div>
        <p className="text-xs font-bold uppercase tracking-wider text-brand-bright">Categorias</p>
        <h1 className="text-4xl font-extrabold tracking-tight">Tudo o que se negocia na Nhonga</h1>
        <p className="mt-2 max-w-2xl text-muted">Ativos e serviços digitais legalmente transferíveis. Em todas as categorias o pagamento fica protegido até à entrega.</p>
      </div>
      <div className="grid gap-5 lg:grid-cols-2">
        {groups.map((g) => {
          const ids = [g.id, ...g.children.map((c) => c.id)];
          return (
            <section key={g.id} className="flex flex-col gap-4 rounded-(--radius-card) border border-line bg-ink-900 p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <Link href={`/marketplace?categoria=${g.slug}`} className="text-xl font-extrabold text-white hover:text-brand-bright">{g.name}</Link>
                  {g.description && <p className="mt-1 text-sm text-snow">{g.description}</p>}
                </div>
                <span className="flex gap-2 text-xs font-bold">
                  <span className="rounded-full bg-burgundy px-2.5 py-1 text-white">{sum(ids, "listings")} anúncios</span>
                  <span className="rounded-full border border-line px-2.5 py-1 text-muted">{sum(ids, "requests")} pedidos</span>
                </span>
              </div>
              <ul className="grid gap-2 sm:grid-cols-2">
                {g.children.map((c) => (
                  <li key={c.id}>
                    <Link href={`/marketplace?categoria=${c.slug}`} className="press flex h-full flex-col gap-0.5 rounded-xl border border-line bg-ink-800 px-3.5 py-2.5 text-white hover:border-line-strong">
                      <span className="flex items-center justify-between gap-2 font-semibold"><span className="truncate">{c.name}</span><span className="text-xs text-muted">{n.get(c.id)?.listings ?? 0}</span></span>
                      {c.description && <span className="line-clamp-2 text-xs text-muted">{c.description}</span>}
                    </Link>
                  </li>
                ))}
              </ul>
              <Link href={`/pedidos?categoria=${g.slug}`} className="text-sm font-bold text-brand-bright">Ver pedidos de compra em {g.name} →</Link>
            </section>
          );
        })}
      </div>
    </main>
  );
}
