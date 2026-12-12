import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { requireUser } from "@/server/session";
import { createTxAction } from "@/server/tx-actions";
import { settings } from "@/server/tx";
import { ActionForm, FieldError } from "@/components/ActionForm";
import { Alert, Card, inputCls } from "@/components/ui";
import { formatMzn } from "@/lib/money";
import { AdminOnly } from "@/components/AdminOnly";

export const metadata = { title: "Iniciar Nhonga" };
const ta = `${inputCls} h-auto py-3 leading-relaxed`;

export default async function Page({ searchParams }: { searchParams: Promise<{ anuncio?: string; pedido?: string; para?: string }> }) {
  const sp = await searchParams;
  const me = await requireUser(`/iniciar${sp.anuncio ? `?anuncio=${encodeURIComponent(sp.anuncio)}` : ""}`);
  if (me.isAdmin) return <AdminOnly />;
  const listing = sp.anuncio && /^[0-9a-f-]{36}$/i.test(sp.anuncio)
    ? (await db.select().from(schema.listings).where(eq(schema.listings.id, sp.anuncio)).limit(1))[0] : undefined;
  const usable = listing && listing.status === "published" && listing.sellerId !== me.id ? listing : undefined;
  // Vindo de um pedido de compra: eu sou o vendedor e o comprador é quem publicou o pedido.
  const pedido = !usable && sp.pedido && /^[0-9a-f-]{36}$/i.test(sp.pedido)
    ? (await db.select({ id: schema.purchaseRequests.id, title: schema.purchaseRequests.title, description: schema.purchaseRequests.description, max: schema.purchaseRequests.budgetMaxCents, status: schema.purchaseRequests.status, buyerId: schema.purchaseRequests.buyerId, username: schema.users.username })
        .from(schema.purchaseRequests).innerJoin(schema.users, eq(schema.users.id, schema.purchaseRequests.buyerId)).where(eq(schema.purchaseRequests.id, sp.pedido)).limit(1))[0] : undefined;
  const fromReq = pedido && pedido.status === "open" && pedido.buyerId !== me.id && pedido.username ? pedido : undefined;
  // Vindo de um perfil (/u/nome): convidar essa pessoa.
  const para = !usable && !fromReq && sp.para && /^[a-z0-9_]{3,30}$/.test(sp.para) ? sp.para : undefined;
  const s = await settings();
  return (
    <main className="mx-auto flex max-w-2xl flex-col gap-6 px-5 py-10">
      <div>
        <h1 className="text-3xl font-extrabold tracking-tight">INICIAR NHONGA</h1>
        <p className="mt-2 text-muted">Crie a sala privada e a primeira proposta de acordo. A outra parte tem de aceitar antes de qualquer pagamento.</p>
      </div>
      {usable && <Card className="p-4 text-sm">Anúncio: <b>{usable.title}</b> · {formatMzn(usable.priceCents)}</Card>}
      {fromReq && <Card className="p-4 text-sm">Resposta ao pedido de compra: <b>{fromReq.title}</b> de <b>@{fromReq.username}</b>. Vai como <b>vendedor</b>.</Card>}
      <ActionForm action={createTxAction} hidden={{ listingId: usable?.id ?? "" }} submit="Criar sala e enviar convite" pending="A criar…">
        <>
          {!usable && (<>
            <fieldset className="flex flex-col gap-2">
              <legend className="mb-2 text-[13px] font-semibold">Neste negócio, eu sou</legend>
              <div className="grid grid-cols-2 gap-3">
                {[["buyer", "Comprador"], ["seller", "Vendedor"]].map(([v, l]) => (
                  <label key={v} className="flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-(--radius-control) border border-line bg-ink-900 font-bold has-checked:border-brand-bright has-checked:bg-burgundy">
                    <input type="radio" name="role" value={v} defaultChecked={(fromReq ? "seller" : "buyer") === v} className="sr-only" />{l}
                  </label>
                ))}
              </div>
            </fieldset>
            <label htmlFor="counterpart" className="text-[13px] font-semibold">Nome de utilizador da outra parte (opcional)</label>
            <input id="counterpart" name="counterpart" placeholder="@utilizador" defaultValue={fromReq ? `@${fromReq.username}` : para ? `@${para}` : undefined} className={inputCls} />
            <p className="-mt-2 text-xs text-muted">Se deixar vazio, recebe um link de convite para enviar por WhatsApp.</p>
            <FieldError name="counterpart" />
          </>)}
          <label htmlFor="title" className="text-[13px] font-semibold">Produto ou serviço</label>
          <input id="title" name="title" maxLength={120} defaultValue={usable?.title ?? fromReq?.title} className={inputCls} />
          <FieldError name="title" />
          <label htmlFor="description" className="text-[13px] font-semibold">Descrição</label>
          <textarea id="description" name="description" rows={4} defaultValue={usable?.description ?? (fromReq ? `Em resposta ao seu pedido: ${fromReq.description}` : undefined)} className={ta} />
          <FieldError name="description" />
          <label htmlFor="amount" className="text-[13px] font-semibold">Preço proposto (MT)</label>
          <input id="amount" name="amount" inputMode="decimal" defaultValue={usable ? String(usable.priceCents / 100) : fromReq?.max ? String(fromReq.max / 100) : ""} className={inputCls} />
          <FieldError name="amount" />
          <label htmlFor="deliveryDays" className="text-[13px] font-semibold">Prazo de entrega (dias depois do pagamento confirmado)</label>
          <input id="deliveryDays" name="deliveryDays" type="number" min={1} max={90} defaultValue={"3"} className={inputCls} />
          <FieldError name="deliveryDays" />
          <label htmlFor="deliveryTerms" className="text-[13px] font-semibold">Condições de entrega</label>
          <textarea id="deliveryTerms" name="deliveryTerms" rows={3} defaultValue={usable?.deliveryConditions} className={ta} />
          <FieldError name="deliveryTerms" />
          <label htmlFor="specialTerms" className="text-[13px] font-semibold">Condições especiais (opcional)</label>
          <textarea id="specialTerms" name="specialTerms" rows={2}  className={ta} />
          <Alert kind="info">Comissão Nhonga: {s.commissionBps / 100}% ({s.commissionPayer === "seller" ? "paga pelo vendedor" : s.commissionPayer === "buyer" ? "paga pelo comprador" : "dividida"}), cobrada só em transações concluídas. Cancelamentos antes da entrega não pagam comissão.</Alert>
        </>
      </ActionForm>
    </main>
  );
}
