import Link from "next/link";
import { notFound } from "next/navigation";
import { and, desc, eq, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { currentUser } from "@/server/session";
import { avatarOf, isAdminAccount } from "@/server/avatar";
import { reputationOf, reviewsFor } from "@/server/reviews";
import { toggleVerifiedAction } from "@/server/admin-actions";
import { ActionForm } from "@/components/ActionForm";
import { Avatar } from "@/components/Avatar";
import { Stars } from "@/components/Stars";
import { ListingList } from "@/components/ListingList";
import { ButtonLink, Card, Pill } from "@/components/ui";
import { formatMzn } from "@/lib/money";
import { fmtDate, timeAgo } from "@/lib/dates";
import { budgetText } from "@/server/requests";

export async function generateMetadata({ params }: { params: Promise<{ username: string }> }) {
  return { title: `@${(await params).username}` };
}

export default async function PublicProfile({ params }: { params: Promise<{ username: string }> }) {
  const { username } = await params;
  if (!/^[a-z0-9_]{3,30}$/.test(username)) notFound();
  const [u] = await db.select({
    id: schema.users.id, displayName: schema.users.displayName, username: schema.users.username, bio: schema.users.bio,
    avatarVersion: schema.users.avatarVersion, email: schema.users.email, googleSub: schema.users.googleSub,
    verified: schema.users.verified, createdAt: schema.users.createdAt, status: schema.users.status,
  }).from(schema.users).where(sql`lower(${schema.users.username}) = ${username}`).limit(1);
  if (!u || u.status !== "active" || isAdminAccount(u)) notFound();
  const me = await currentUser();
  const [rep, reviews, listings, requests] = await Promise.all([
    reputationOf([u.id]).then((m) => m.get(u.id)!),
    reviewsFor(u.id, 30),
    db.select({
      id: schema.listings.id, title: schema.listings.title, priceCents: schema.listings.priceCents, publishedAt: schema.listings.publishedAt,
      category: schema.categories.name, seller: schema.users.displayName, sellerId: schema.users.id, sellerAvatarVersion: schema.users.avatarVersion,
      sellerEmail: schema.users.email, sellerGoogleSub: schema.users.googleSub, sellerIsVerified: schema.users.verified,
      coverId: sql<string | null>`(select li.id from listing_images li where li.listing_id = ${schema.listings.id} order by li.position limit 1)`,
      views: schema.listings.views, featured: schema.listings.featured, updatedAt: schema.listings.updatedAt,
    }).from(schema.listings).innerJoin(schema.categories, eq(schema.categories.id, schema.listings.categoryId)).innerJoin(schema.users, eq(schema.users.id, schema.listings.sellerId))
      .where(and(eq(schema.listings.sellerId, u.id), eq(schema.listings.status, "published"))).orderBy(desc(schema.listings.publishedAt)).limit(30),
    db.select().from(schema.purchaseRequests).where(and(eq(schema.purchaseRequests.buyerId, u.id), eq(schema.purchaseRequests.status, "open"))).orderBy(desc(schema.purchaseRequests.createdAt)).limit(10),
  ]);
  const isMe = me?.id === u.id;
  const dist = [5, 4, 3, 2, 1].map((n) => ({ n, c: reviews.filter((r) => r.rating === n).length }));
  return (
    <main className="mx-auto flex max-w-5xl flex-col gap-8 px-5 py-10">
      <section className="flex flex-col gap-5 rounded-(--radius-card) border border-line bg-[linear-gradient(160deg,var(--color-burgundy),var(--color-ink-900)_60%)] p-6 sm:flex-row sm:items-center">
        <Avatar {...avatarOf(u)} size={104} />
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-3xl font-extrabold tracking-tight break-words">{u.displayName}</h1>
            {u.verified && <Pill tone="ok">Vendedor verificado</Pill>}
          </div>
          <p className="text-sm text-muted">@{u.username} · membro desde {fmtDate(u.createdAt)}</p>
          {u.bio && <p className="max-w-2xl text-snow">{u.bio}</p>}
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
            <Stars value={rep.avg} count={rep.count} />
            <span><b className="text-white">{rep.sales}</b> <span className="text-muted">vendas</span></span>
            <span><b className="text-white">{rep.purchases}</b> <span className="text-muted">compras</span></span>
            <span><b className="text-white">{listings.length}</b> <span className="text-muted">anúncios</span></span>
          </div>
        </div>
        <div className="flex flex-col gap-2">
          {isMe ? <ButtonLink href="/perfil" variant="secondary">Editar perfil</ButtonLink>
            : !me?.isAdmin && <ButtonLink href={me ? `/iniciar?para=${u.username}` : `/entrar?next=${encodeURIComponent(`/iniciar?para=${u.username}`)}`}>INICIAR NHONGA</ButtonLink>}
          {me?.isAdmin && (
            <ActionForm action={toggleVerifiedAction} hidden={{ userId: u.id, on: u.verified ? "0" : "1" }} submit={u.verified ? "Retirar verificação" : "Marcar como verificado"} pending="…" variant="secondary" />
          )}
        </div>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-xl font-bold">Anúncios ({listings.length})</h2>
        {listings.length ? <ListingList rows={listings} reps={new Map([[u.id, rep]])} /> : <Card className="p-6 text-muted">Sem anúncios publicados.</Card>}
      </section>

      {requests.length > 0 && (
        <section className="flex flex-col gap-3">
          <h2 className="text-xl font-bold">Procura ({requests.length})</h2>
          <ul className="flex flex-col gap-2">
            {requests.map((r) => (
              <li key={r.id}><Link href={`/pedidos/${r.id}`} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-ink-900 p-4 text-white hover:border-line-strong">
                <span className="min-w-0 flex-1 font-semibold">{r.title}</span><span className="text-sm font-bold text-ok">{budgetText(r.budgetMinCents, r.budgetMaxCents, formatMzn)}</span>
              </Link></li>
            ))}
          </ul>
        </section>
      )}

      <section className="flex flex-col gap-3">
        <h2 className="text-xl font-bold">Avaliações ({rep.count})</h2>
        {rep.count > 0 && (
          <Card className="grid gap-4 p-5 sm:grid-cols-[180px_1fr] sm:items-center">
            <div className="flex flex-col items-start gap-1"><span className="text-4xl font-extrabold">{rep.avg?.toFixed(1)}</span><Stars value={rep.avg} label={false} /><span className="text-xs text-muted">{rep.count} avaliações</span></div>
            <ul className="flex flex-col gap-1">
              {dist.map((d) => (
                <li key={d.n} className="flex items-center gap-2 text-xs text-muted"><span className="w-3">{d.n}</span>
                  <span className="h-2 flex-1 overflow-hidden rounded-full bg-ink-800"><span className="block h-full rounded-full bg-[#E3A008]" style={{ width: `${reviews.length ? (d.c / reviews.length) * 100 : 0}%` }} /></span><span className="w-6 text-right">{d.c}</span></li>
              ))}
            </ul>
          </Card>
        )}
        {reviews.length === 0 ? <Card className="p-6 text-muted">Ainda sem avaliações. As avaliações aparecem depois de Nhongas concluídas.</Card> : (
          <ul className="flex flex-col gap-2">
            {reviews.map((r) => (
              <li key={r.id} className="flex gap-3 rounded-xl border border-line bg-ink-900 p-4">
                <Avatar {...avatarOf({ id: r.reviewerId, displayName: r.reviewer, avatarVersion: r.reviewerAvatarVersion, email: r.reviewerEmail, googleSub: r.reviewerGoogleSub })} size={36} />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1"><b className="text-white">{r.reviewer}</b><Stars value={r.rating} size={13} label={false} /><span className="text-xs text-muted">{r.role === "seller" ? "comprou-lhe" : "vendeu-lhe"} · {timeAgo(r.createdAt)}</span></div>
                  <p className="mt-0.5 truncate text-xs text-muted">{r.txTitle}</p>
                  {r.comment && <p className="mt-1.5 text-sm text-snow">{r.comment}</p>}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}
