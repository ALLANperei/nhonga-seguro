import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { and, eq, inArray, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { env, rihaLive } from "@/lib/env";
import { formatMzn } from "@/lib/money";
import { adminUserIds, event, notify, transition } from "./tx";
import { audit } from "./audit";

/**
 * Integração com o RIHA (riha.co.mz/docs).
 * Regra de ouro: um pagamento só conta quando o RIHA o confirma numa consulta servidor→servidor
 * (GET da sessão e do pagamento) — nunca pelo regresso do navegador nem pelo corpo do webhook sozinho.
 */

type RihaError = { error?: { code?: string; message?: string; request_id?: string } };
export class RihaApiError extends Error {
  constructor(public status: number, public code: string | undefined, message: string) { super(message); }
}

function base() {
  const b = env().RIHA_API_BASE.replace(/\/$/, "");
  // Com chave de produção, só falamos com o RIHA verdadeiro.
  if (rihaLive() && new URL(b).hostname !== "riha.co.mz") throw new Error("RIHA_API_BASE inválido para chave de produção.");
  return b;
}

async function call<T>(method: "GET" | "POST", path: string, body?: unknown, idempotencyKey?: string): Promise<T> {
  const headers: Record<string, string> = { Authorization: `Bearer ${env().RIHA_SECRET_KEY}`, Accept: "application/json" };
  if (body) headers["Content-Type"] = "application/json";
  if (idempotencyKey) headers["Idempotency-Key"] = idempotencyKey;
  let last: unknown;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const res = await fetch(base() + path, { method, headers, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(15_000), cache: "no-store" });
      const json = (await res.json().catch(() => ({}))) as T & RihaError;
      if (res.ok) return json;
      if (res.status >= 500 || res.status === 429) { last = new RihaApiError(res.status, json.error?.code, json.error?.message ?? "Erro do RIHA"); }
      else throw new RihaApiError(res.status, json.error?.code, json.error?.message ?? `Erro ${res.status} do RIHA`);
    } catch (e) {
      if (e instanceof RihaApiError && e.status < 500 && e.status !== 429) throw e;
      last = e;
    }
    await new Promise((r) => setTimeout(r, 400 * (attempt + 1)));
  }
  throw last instanceof Error ? last : new Error("Falha a contactar o RIHA");
}

export type RihaSession = {
  id: string; status: string; amount: number; currency: string; url: string; client_reference_id: string | null;
  payment: string | { id: string } | null; expires_at: number; livemode: boolean;
};
export type RihaPayment = {
  id: string; reference: string; status: string; amount: number; fee?: number; net?: number; currency?: string;
  failure_code?: string | null; payment_method?: { type?: string }; source?: { checkout_session?: string };
  client_reference_id?: string | null; metadata?: Record<string, string>; livemode: boolean;
};

export function createSession(input: {
  amountCents: number; txRef: string; txId: string; invoiceId: string; title: string; phoneE164?: string | null; name: string;
  expiresAt: Date; idempotencyKey: string;
}) {
  const app = env().APP_URL.replace(/\/$/, "");
  return call<RihaSession>("POST", "/checkout/sessions", {
    amount: input.amountCents,
    currency: "MZN",
    success_url: `${app}/t/${input.txRef}/pagar?sessao={CHECKOUT_SESSION_ID}`,
    cancel_url: `${app}/t/${input.txRef}/pagar?cancelado=1`,
    client_reference_id: input.txRef,
    customer: { name: input.name.slice(0, 80), ...(input.phoneE164 && /^\+258\d{9}$/.test(input.phoneE164) ? { phone: input.phoneE164 } : {}) },
    line_items: [{ name: input.title.slice(0, 120), quantity: 1, unit_amount: input.amountCents }],
    payment_method_types: ["mpesa", "emola", "bim"],
    reference_prefix: "NHONGA",
    metadata: { tx_id: input.txId, invoice_id: input.invoiceId, tx_ref: input.txRef },
    expires_at: Math.floor(input.expiresAt.getTime() / 1000),
    description: `Nhonga Seguro · ${input.txRef} · pagamento protegido`,
    locale: "pt-MZ",
  }, input.idempotencyKey);
}

export const getSession = (id: string) => call<RihaSession>("GET", `/checkout/sessions/${encodeURIComponent(id)}`);
export const getPayment = (id: string) => call<RihaPayment>("GET", `/payments/${encodeURIComponent(id)}`);

/** Verifica o cabeçalho Riha-Signature: t=…,v1=… · HMAC-SHA256(t + "." + corpo bruto) · tolerância 5 min. */
export function verifySignature(rawBody: string, header: string | null, nowSec = Math.floor(Date.now() / 1000)) {
  const secret = env().RIHA_WEBHOOK_SECRET;
  if (!secret || !header) return false;
  const parts = Object.fromEntries(header.split(",").map((p) => { const i = p.indexOf("="); return [p.slice(0, i).trim(), p.slice(i + 1).trim()]; }));
  const t = Number(parts.t);
  const sigs = header.split(",").filter((p) => p.trim().startsWith("v1=")).map((p) => p.trim().slice(3));
  if (!Number.isFinite(t) || !sigs.length || Math.abs(nowSec - t) > 300) return false;
  const expected = createHmac("sha256", secret).update(`${parts.t}.${rawBody}`).digest();
  return sigs.some((s) => {
    const got = Buffer.from(s, "hex");
    return got.length === expected.length && timingSafeEqual(got, expected);
  });
}

const paymentIdOf = (p: RihaSession["payment"]) => (typeof p === "string" ? p : p?.id) ?? null;

export type SettleResult = "paid" | "already" | "pending" | "failed" | "expired" | "mismatch" | "unknown";

/**
 * Confirma (ou não) um pagamento a partir do RIHA. Idempotente: pode ser chamado pelo webhook e pelo
 * regresso do comprador ao mesmo tempo — o índice único na referência garante um só registo.
 */
export async function settleSession(sessionId: string, source: "webhook" | "retorno"): Promise<SettleResult> {
  const [co] = await db.select().from(schema.gatewayCheckouts).where(eq(schema.gatewayCheckouts.sessionId, sessionId)).limit(1);
  if (!co) return "unknown"; // sessão que não foi criada por nós
  if (co.status === "completed") return "already";
  const s = await getSession(sessionId);
  if (s.livemode !== rihaLive()) return "mismatch";
  const payId = paymentIdOf(s.payment);
  if (!payId) {
    if (s.status === "expired") {
      await db.update(schema.gatewayCheckouts).set({ status: "expired", updatedAt: new Date() }).where(and(eq(schema.gatewayCheckouts.id, co.id), eq(schema.gatewayCheckouts.status, "open")));
      return "expired";
    }
    return "pending";
  }
  const p = await getPayment(payId);
  if (p.status === "failed") {
    await db.update(schema.gatewayCheckouts).set({ failureCode: p.failure_code ?? "failed", updatedAt: new Date() }).where(eq(schema.gatewayCheckouts.id, co.id));
    return "failed";
  }
  if (p.status === "processing") return "pending";
  if (p.status !== "succeeded") {
    await notify(await adminUserIds(), co.txId, `RIHA: pagamento ${p.id} está "${p.status}". Verifique no painel do RIHA.`);
    return "mismatch";
  }

  const [tx] = await db.select().from(schema.transactions).where(eq(schema.transactions.id, co.txId)).limit(1);
  // Tudo tem de bater certo com o que nós pedimos: valor, moeda, transação, modo.
  const sessionOk = s.amount === co.amountCents && s.currency === "MZN" && s.client_reference_id === tx.ref;
  const payOk = p.amount === co.amountCents && (p.currency ?? "MZN") === "MZN" && p.livemode === co.livemode
    && (!p.source?.checkout_session || p.source.checkout_session === sessionId);
  if (!sessionOk || !payOk) {
    await audit({ actorUserId: null, action: "riha.mismatch", entityType: "transaction", entityId: tx.id,
      metadata: { sessionId, payId, sessionAmount: s.amount, payAmount: p.amount, expected: co.amountCents } });
    await notify(await adminUserIds(), tx.id, `RIHA: pagamento com dados que não batem certo em ${tx.ref}. Verifique no painel do RIHA.`);
    return "mismatch";
  }

  const ref = (p.reference || p.id).slice(0, 40);
  const inserted = await db.insert(schema.payments).values({
    txId: tx.id, invoiceId: co.invoiceId, provider: "riha", destinationId: null, providerRef: ref, amountCents: p.amount,
    paidAtText: new Date().toISOString().slice(0, 16).replace("T", " "), status: "confirmed", submittedBy: co.buyerId,
    reviewedAt: new Date(), reviewNote: `Confirmado automaticamente pelo RIHA (${p.payment_method?.type ?? "carteira"}).`,
    gatewayPaymentId: p.id, gatewayFeeCents: p.fee ?? Math.round(p.amount * 0.06),
  }).onConflictDoNothing().returning({ id: schema.payments.id });
  if (inserted.length === 0) {
    // Já registado por outro pedido (webhook + regresso ao mesmo tempo)? Só se for exatamente o mesmo pagamento.
    const [same] = await db.select({ id: schema.payments.id }).from(schema.payments)
      .where(and(eq(schema.payments.provider, "riha"), eq(schema.payments.gatewayPaymentId, p.id))).limit(1);
    if (!same) {
      await audit({ actorUserId: null, action: "riha.duplicate_reference", entityType: "transaction", entityId: tx.id, metadata: { sessionId, payId: p.id, ref } });
      await notify(await adminUserIds(), tx.id, `RIHA: a referência ${ref} já existe noutro pagamento (${tx.ref}). Verifique no painel do RIHA.`);
      return "mismatch";
    }
    await db.update(schema.gatewayCheckouts).set({ status: "completed", failureCode: null, updatedAt: new Date() }).where(eq(schema.gatewayCheckouts.id, co.id));
    return "already";
  }
  await db.update(schema.gatewayCheckouts).set({ status: "completed", failureCode: null, updatedAt: new Date() }).where(eq(schema.gatewayCheckouts.id, co.id));

  // Fechar outras sessões abertas da mesma fatura (o comprador pode ter aberto duas).
  await db.update(schema.gatewayCheckouts).set({ status: "expired", updatedAt: new Date() })
    .where(and(eq(schema.gatewayCheckouts.invoiceId, co.invoiceId), eq(schema.gatewayCheckouts.status, "open"), sql`${schema.gatewayCheckouts.id} <> ${co.id}`));

  const method = p.payment_method?.type === "emola" ? "e-Mola" : p.payment_method?.type === "bim" ? "BIM" : "M-Pesa";
  if (await transition(tx.id, ["awaiting_payment", "payment_under_review"], "execution")) {
    await event(tx.id, null, "system", `Pagamento de ${formatMzn(p.amount)} recebido por ${method} e confirmado automaticamente pelo RIHA (ref. ${ref}). O dinheiro fica guardado pela Nhonga até o comprador confirmar a entrega. O vendedor já pode iniciar a execução.`);
    await notify([tx.sellerId], tx.id, `Pagamento confirmado. Já pode iniciar a execução da transação (${tx.ref}).`);
    await notify([tx.buyerId], tx.id, `Pagamento recebido e confirmado (${tx.ref}). O dinheiro fica protegido até confirmar a entrega.`);
    // Se o comprador também tinha enviado um comprovativo manual, ele deixa de ser necessário.
    await db.update(schema.payments).set({ status: "rejected", reviewNote: "Substituído pelo pagamento automático RIHA." })
      .where(and(eq(schema.payments.txId, tx.id), eq(schema.payments.status, "submitted"), inArray(schema.payments.provider, ["mpesa", "emola", "mcash"])));
  } else {
    // Pagou depois de a Nhonga ter sido cancelada/expirada: avisar a administração para devolver.
    await event(tx.id, null, "system", `Chegou um pagamento RIHA de ${formatMzn(p.amount)} (ref. ${ref}), mas esta Nhonga já não estava a aguardar pagamento. A equipa Nhonga vai devolver o valor.`);
    await notify(await adminUserIds(), tx.id, `ATENÇÃO: pagamento RIHA recebido em ${tx.ref}, que já não aguardava pagamento. Devolva ${formatMzn(p.amount)} ao comprador.`);
  }
  await audit({ actorUserId: null, action: "payment.confirmed_riha", entityType: "transaction", entityId: tx.id, metadata: { sessionId, payId: p.id, ref, source } });
  return "paid";
}
