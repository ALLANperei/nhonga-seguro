"use server";

import { redirect } from "next/navigation";
import { and, count, desc, eq, gt } from "drizzle-orm";
import { db, schema } from "@/db";
import { rihaEnabled, rihaLive } from "@/lib/env";
import { currentUser } from "./session";
import { currentInvoice, loadTxById } from "./tx";
import { hit } from "./throttle";
import { audit } from "./audit";
import { clientIp } from "./request";
import { type FormState, str } from "./forms";
import { createSession, RihaApiError } from "./riha";

/** Comprador: abre a página segura do RIHA para pagar a fatura atual. */
export async function startRihaCheckoutAction(_: FormState, fd: FormData): Promise<FormState> {
  const me = await currentUser();
  if (!me) redirect("/entrar");
  if (!rihaEnabled()) return { error: "O pagamento automático não está disponível. Use o pagamento por transferência." };
  const l = await loadTxById(str(fd, "txId", 40), me);
  if (!l || l.role !== "buyer") return { error: "Só o comprador pode pagar esta Nhonga." };
  if (l.tx.status !== "awaiting_payment") return { error: "Esta Nhonga não está a aguardar pagamento." };
  if (str(fd, "rules", 5) !== "on") return { fieldErrors: { rules: "Confirme que leu as regras de segurança." } };
  const inv = await currentInvoice(l.tx.id);
  if (!inv) return { error: "Fatura não encontrada." };
  if (inv.dueAt.getTime() < Date.now()) return { error: "O prazo desta fatura terminou. Peça ao vendedor para propor o acordo de novo." };
  const t = await hit(`riha:checkout:${me.id}`, { limit: 15, windowSec: 3600, lockSec: 3600 });
  if (!t.allowed) return { error: "Demasiadas tentativas de pagamento. Tente daqui a uma hora." };

  // Reutilizar uma sessão aberta que ainda tenha pelo menos 5 minutos.
  const [open] = await db.select().from(schema.gatewayCheckouts)
    .where(and(eq(schema.gatewayCheckouts.invoiceId, inv.id), eq(schema.gatewayCheckouts.status, "open"),
      eq(schema.gatewayCheckouts.livemode, rihaLive()), gt(schema.gatewayCheckouts.expiresAt, new Date(Date.now() + 5 * 60_000))))
    .orderBy(desc(schema.gatewayCheckouts.createdAt)).limit(1);
  if (open && open.failureCode === null) redirect(open.url);

  const [{ n }] = await db.select({ n: count() }).from(schema.gatewayCheckouts).where(eq(schema.gatewayCheckouts.invoiceId, inv.id));
  // Entre 15 min e 1 h (limites do RIHA), sem passar muito do prazo da fatura.
  const until = Math.max(Date.now() + 16 * 60_000, Math.min(Date.now() + 60 * 60_000, inv.dueAt.getTime()));
  let session;
  try {
    session = await createSession({
      amountCents: inv.totalCents, txRef: l.tx.ref, txId: l.tx.id, invoiceId: inv.id, title: l.tx.title,
      phoneE164: me.contactPhone, name: me.displayName, expiresAt: new Date(until), idempotencyKey: `nhonga-${inv.id}-${n + 1}`,
    });
  } catch (e) {
    console.error("RIHA createSession", e instanceof RihaApiError ? `${e.status} ${e.code}` : e);
    return { error: "Não foi possível abrir o pagamento agora. Tente de novo dentro de alguns minutos." };
  }
  if (!session?.url?.startsWith("https://") && !(session?.url?.startsWith("http://localhost") && !rihaLive())) {
    return { error: "Resposta inválida do RIHA. Tente de novo." };
  }
  await db.insert(schema.gatewayCheckouts).values({
    txId: l.tx.id, invoiceId: inv.id, buyerId: me.id, sessionId: session.id, url: session.url, amountCents: inv.totalCents,
    livemode: session.livemode, expiresAt: new Date((session.expires_at ?? until / 1000) * 1000),
  }).onConflictDoNothing();
  await audit({ actorUserId: me.id, action: "riha.checkout_created", entityType: "transaction", entityId: l.tx.id, metadata: { sessionId: session.id }, ip: await clientIp() });
  redirect(session.url);
}
