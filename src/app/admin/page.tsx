import Link from "next/link";
import { and, desc, eq, ilike, inArray, ne, or, sql } from "drizzle-orm";
import { escapeLike } from "@/server/listings";
import { SearchBox } from "@/components/SearchBox";
import { db, schema } from "@/db";
import { requireAdmin } from "@/server/session";
import { reviewListingAction } from "@/server/tx-actions";
import { ActionForm } from "@/components/ActionForm";
import { Alert, ButtonLink, Card, Pill, inputCls } from "@/components/ui";
import { ListingStatus } from "@/components/ListingStatus";
import { DeleteListingForm } from "@/components/forms/DeleteListingForm";
import { formatMzn } from "@/lib/money";
import { fmtDateTime } from "@/lib/dates";
import { STATUS_LABEL, STATUS_TONE, type TxStatus } from "@/lib/tx-rules";

export const metadata = { title: "Administração" };

export default async function Admin({ searchParams }: { searchParams: Promise<{ apagado?: string; q?: string }> }) {
  await requireAdmin();
  const sp = await searchParams;
  const attention: TxStatus[] = ["payment_under_review", "release_pending", "refund_pending", "dispute_open"];
  const [todo, listings, recent, totals, allListings] = await Promise.all([
    db.select().from(schema.transactions).where(inArray(schema.transactions.status, attention)).orderBy(schema.transactions.updatedAt).limit(100),
    db.select({ id: schema.listings.id, title: schema.listings.title, priceCents: schema.listings.priceCents, description: schema.listings.description, seller: schema.users.displayName,
      coverId: sql<string | null>`(select li.id from listing_images li where li.listing_id = ${schema.listings.id} order by li.position limit 1)`,
      photos: sql<number>`(select count(*)::int from listing_images li where li.listing_id = ${schema.listings.id})` })
      .from(schema.listings).innerJoin(schema.users, eq(schema.users.id, schema.listings.sellerId))
      .where(eq(schema.listings.status, "pending_review")).orderBy(schema.listings.createdAt).limit(50),
    db.select().from(schema.transactions).orderBy(desc(schema.transactions.updatedAt)).limit(30),
    db.execute<{ completed: number; volume: string; commissions: string; refunds: string; fees: string }>(sql`
      select (select count(*)::int from transactions where status = 'completed') as completed,
             coalesce((select sum(amount_cents + commission_cents) from payouts where kind = 'release'), 0)::text as volume,
             coalesce((select sum(commission_cents) from payouts where kind = 'release'), 0)::text as commissions,
             coalesce((select sum(amount_cents) from payouts where kind = 'refund'), 0)::text as refunds,
             coalesce((select sum(gateway_fee_cents) from payments where provider = 'riha' and status = 'confirmed'), 0)::text as fees`),
    db.select({ id: schema.listings.id, title: schema.listings.title, priceCents: schema.listings.priceCents, status: schema.listings.status, seller: schema.users.displayName })
      .from(schema.listings).innerJoin(schema.users, eq(schema.users.id, schema.listings.sellerId))
      .where(sp.q ? and(ne(schema.listings.status, "pending_review"), or(ilike(schema.listings.title, `%${escapeLike(sp.q.slice(0, 80))}%`), ilike(schema.users.displayName, `%${escapeLike(sp.q.slice(0, 80))}%`))) : ne(schema.listings.status, "pending_review"))
      .orderBy(desc(schema.listings.createdAt)).limit(100),
  ]);
  const t = totals.rows[0];
  const what: Partial<Record<TxStatus, string>> = { payment_under_review: "Verificar comprovativo", release_pending: "Transferir ao vendedor", refund_pending: "Reembolsar comprador", dispute_open: "Decidir disputa" };
  return (
    <main className="mx-auto flex max-w-6xl flex-col gap-8 px-5 py-10">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="text-3xl font-extrabold tracking-tight">Administração</h1>
        <div className="flex flex-wrap gap-2"><ButtonLink href="/admin/seguranca" variant="secondary">Segurança e bloqueios</ButtonLink><ButtonLink href="/admin/configuracao" variant="secondary">Números de pagamento e comissão</ButtonLink></div>
      </div>
      {sp.apagado && <Alert kind="ok">Anúncio apagado. O vendedor foi avisado.</Alert>}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        {[["Transações concluídas", String(t.completed)], ["Volume concluído", formatMzn(Number(t.volume))], ["Comissões recebidas", formatMzn(Number(t.commissions))], ["Reembolsos feitos", formatMzn(Number(t.refunds))], ["Taxas RIHA (6%)", formatMzn(Number(t.fees))]].map(([k, v]) => (
          <Card key={k} className="p-5"><p className="text-sm text-muted">{k}</p><p className="mt-1 text-2xl font-extrabold">{v}</p></Card>
        ))}
      </div>
      <p className="-mt-4 text-xs text-muted">Os valores contam só transferências registadas. O dinheiro dos clientes não é receita da Nhonga: só a comissão é.</p>

      <section className="flex flex-col gap-3">
        <h2 className="text-xl font-bold">Para fazer agora ({todo.length})</h2>
        {todo.length === 0 ? <Card className="p-6 text-muted">Nada pendente.</Card> : (
          <ul className="flex flex-col gap-2">
            {todo.map((x) => (
              <li key={x.id}><Link href={`/t/${x.ref}`} className="press flex flex-wrap items-center gap-3 rounded-xl border border-pending/30 bg-ink-900 p-4 text-white hover:border-pending/60">
                <span className="font-bold text-pending">{what[x.status as TxStatus]}</span>
                <span className="min-w-0 flex-1 truncate">{x.ref} · {x.title}</span>
                <span className="text-xs text-muted">{fmtDateTime(x.updatedAt)}</span>
              </Link></li>
            ))}
          </ul>
        )}
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-xl font-bold">Anúncios por rever ({listings.length})</h2>
        {listings.map((l) => (
          <Card key={l.id} className="flex flex-col gap-3 p-5">
            <div className="flex flex-wrap justify-between gap-2"><Link href={`/anuncios/${l.id}`} className="font-bold text-white break-words">{l.title}</Link><span className="font-bold">{formatMzn(l.priceCents)}</span></div>
            <p className="line-clamp-3 text-sm text-muted break-words">{l.description}</p>
            {l.coverId && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={`/api/imagens/${l.coverId}`} alt="" className="h-40 w-full max-w-xs rounded-xl object-cover" />
            )}
            <p className="text-xs text-muted">Vendedor: {l.seller} · {l.photos} foto(s) · abra o anúncio para ver todas</p>
            <div className="grid gap-3 sm:grid-cols-2">
              <ActionForm action={reviewListingAction} hidden={{ listingId: l.id, decision: "publicar" }} submit="Publicar" pending="…" />
              <ActionForm action={reviewListingAction} hidden={{ listingId: l.id, decision: "rejeitar" }} submit="Rejeitar" pending="…" variant="ghost">
                <label className="sr-only" htmlFor={`n-${l.id}`}>Motivo</label>
                <input id={`n-${l.id}`} name="note" placeholder="Motivo da rejeição" className={inputCls} />
              </ActionForm>
            </div>
            <DeleteListingForm listingId={l.id} compact admin />
          </Card>
        ))}
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-xl font-bold">Todos os anúncios ({allListings.length})</h2>
        <SearchBox action="/admin" scope="anuncios" placeholder="Procurar anúncio ou vendedor" defaultValue={sp.q} />
        {allListings.length === 0 ? <Card className="p-6 text-muted">Ainda não há anúncios publicados.</Card> : (
          <ul className="flex flex-col gap-2">
            {allListings.map((l) => (
              <li key={l.id} className="flex flex-col gap-2 rounded-xl border border-line bg-ink-900 p-3.5">
                <div className="flex flex-wrap items-center gap-3">
                  <Link href={`/anuncios/${l.id}`} className="min-w-0 flex-1 truncate font-semibold text-white">{l.title}</Link>
                  <span className="text-sm text-snow">{formatMzn(l.priceCents)}</span>
                  <ListingStatus status={l.status} />
                </div>
                <span className="text-xs text-muted">Vendedor: {l.seller}</span>
                <DeleteListingForm listingId={l.id} compact admin />
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="flex flex-col gap-3">
        <h2 id="transacoes" className="scroll-mt-24 text-xl font-bold">Transações recentes</h2>
        <ul className="flex flex-col gap-2">
          {recent.map((x) => (
            <li key={x.id}><Link href={`/t/${x.ref}`} className="flex flex-wrap items-center gap-3 rounded-xl border border-line bg-ink-900 p-3.5 text-white hover:border-line-strong">
              <span className="min-w-0 flex-1 truncate text-sm">{x.ref} · {x.title}</span>
              <Pill tone={STATUS_TONE[x.status as TxStatus]}>{STATUS_LABEL[x.status as TxStatus]}</Pill>
            </Link></li>
          ))}
        </ul>
      </section>
    </main>
  );
}
