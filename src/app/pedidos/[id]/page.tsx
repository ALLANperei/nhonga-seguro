import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { currentUser } from "@/server/session";
import { closeRequestAction } from "@/server/request-actions";
import { budgetText } from "@/server/requests";
import { reputationOf } from "@/server/reviews";
import { countView } from "@/server/views";
import { avatarOf } from "@/server/avatar";
import { ActionForm } from "@/components/ActionForm";
import { Alert, ButtonLink, Card, Pill } from "@/components/ui";
import { Avatar } from "@/components/Avatar";
import { Stars } from "@/components/Stars";
import { formatMzn } from "@/lib/money";
import { fmtDate, timeAgo } from "@/lib/dates";

export const metadata = { title: "Pedido de compra" };

export default async function Pedido({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ novo?: string }> }) {
  const { id } = await params;
  const sp = await searchParams;
  if (!z.string().uuid().safeParse(id).success) notFound();
  const me = await currentUser();
  const [r] = await db.select({
    id: schema.purchaseRequests.id, title: schema.purchaseRequests.title, description: schema.purchaseRequests.description,
    min: schema.purchaseRequests.budgetMinCents, max: schema.purchaseRequests.budgetMaxCents, status: schema.purchaseRequests.status,
    views: schema.purchaseRequests.views, createdAt: schema.purchaseRequests.createdAt, category: schema.categories.name, categorySlug: schema.categories.slug,
    buyerId: schema.users.id, buyer: schema.users.displayName, buyerUsername: schema.users.username, buyerAv: schema.users.avatarVersion,
    buyerEmail: schema.users.email, buyerSub: schema.users.googleSub, buyerSince: schema.users.createdAt,
  }).from(schema.purchaseRequests)
    .innerJoin(schema.categories, eq(schema.categories.id, schema.purchaseRequests.categoryId))
    .innerJoin(schema.users, eq(schema.users.id, schema.purchaseRequests.buyerId))
    .where(eq(schema.purchaseRequests.id, id)).limit(1);
  if (!r || (r.status === "removed" && r.buyerId !== me?.id && !me?.isAdmin)) notFound();
  const mine = me?.id === r.buyerId;
  if (!me?.isAdmin) await countView("request", r.id, r.buyerId, me?.id ?? null);
  const rep = (await reputationOf([r.buyerId])).get(r.buyerId)!;
  return (
    <main className="mx-auto grid max-w-5xl gap-6 px-5 py-10 lg:grid-cols-[1fr_320px]">
      <section className="flex min-w-0 flex-col gap-4">
        {sp.novo && mine && <Alert kind="ok">Pedido publicado. Vai receber um convite quando um vendedor lhe propuser uma Nhonga.</Alert>}
        <div className="flex flex-wrap gap-2"><Pill tone="muted">{r.category}</Pill>{r.status === "open" ? <Pill tone="ok">Aberto</Pill> : <Pill tone="muted">{r.status === "closed" ? "Fechado" : "Removido"}</Pill>}</div>
        <h1 className="text-3xl font-extrabold leading-tight tracking-tight break-words">{r.title}</h1>
        <p className="text-sm text-muted">Publicado {timeAgo(r.createdAt)} · {r.views} visualizações</p>
        <Card className="p-5"><h2 className="font-bold">Detalhes</h2><p className="mt-2 whitespace-pre-wrap leading-relaxed text-snow">{r.description}</p></Card>
      </section>
      <aside className="flex flex-col gap-4">
        <Card className="flex flex-col gap-3 p-5">
          <span className="text-sm text-muted">Orçamento</span>
          <span className="text-2xl font-extrabold">{budgetText(r.min, r.max, formatMzn)}</span>
          {r.status === "open" && !mine && !me?.isAdmin && r.buyerUsername && (
            <ButtonLink href={me ? `/iniciar?pedido=${r.id}` : `/entrar?next=${encodeURIComponent(`/iniciar?pedido=${r.id}`)}`} className="w-full">TENHO ISTO: PROPOR NHONGA</ButtonLink>
          )}
          {mine && r.status === "open" && <ActionForm action={closeRequestAction} hidden={{ id: r.id }} submit="Já encontrei: fechar pedido" pending="…" variant="secondary" />}
          {me?.isAdmin && !mine && r.status !== "removed" && <ActionForm action={closeRequestAction} hidden={{ id: r.id }} submit="Remover pedido (admin)" pending="…" variant="secondary" />}
          <p className="text-xs text-muted">O comprador só paga depois de aceitar o acordo. O dinheiro fica com a Nhonga até ele confirmar a entrega.</p>
        </Card>
        <Card className="flex flex-col gap-3 p-5">
          <span className="text-sm text-muted">Quem procura</span>
          <a href={r.buyerUsername ? `/u/${r.buyerUsername}` : undefined} className="flex items-center gap-3 text-white">
            <Avatar {...avatarOf({ id: r.buyerId, displayName: r.buyer, avatarVersion: r.buyerAv, email: r.buyerEmail, googleSub: r.buyerSub })} size={48} />
            <span className="min-w-0"><span className="block truncate font-bold">{r.buyer}</span>{r.buyerUsername && <span className="block text-xs text-muted">@{r.buyerUsername}</span>}</span>
          </a>
          <Stars value={rep.avg} count={rep.count} />
          <span className="text-xs text-muted">{rep.purchases} compras concluídas · membro desde {fmtDate(r.buyerSince)}</span>
        </Card>
      </aside>
    </main>
  );
}
