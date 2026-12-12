import { strike } from "./ipban";
import { clientIp } from "./request";
import "server-only";
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { adminEmails } from "@/lib/env";
import type { TxStatus } from "@/lib/tx-rules";
import type { CurrentUser } from "./session";

export type Tx = typeof schema.transactions.$inferSelect;

export async function nextRef() {
  const r = await db.execute<{ n: string }>(sql`select nextval('tx_ref_seq')::text as n`);
  return `NHONGA-${new Date().getFullYear()}-${String(r.rows[0].n).padStart(6, "0")}`;
}

/** Devolve a transação só se o utilizador for comprador, vendedor ou administrador. Caso contrário null (404). */
export async function loadTxFor(ref: string, me: CurrentUser): Promise<{ tx: Tx; role: "buyer" | "seller" | "admin" } | null> {
  if (!/^NHONGA-\d{4}-\d{6}$/.test(ref)) return null;
  const [tx] = await db.select().from(schema.transactions).where(eq(schema.transactions.ref, ref)).limit(1);
  if (!tx) return null;
  if (tx.buyerId === me.id) return { tx, role: "buyer" };
  if (tx.sellerId === me.id) return { tx, role: "seller" };
  if (me.isAdmin) return { tx, role: "admin" };
  // Tentar abrir a Nhonga de outras pessoas é sinal de ataque.
  await strike(await clientIp(), "tentou abrir a Nhonga de outra pessoa", 2);
  return null;
}

export async function loadTxById(id: string, me: CurrentUser) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const [tx] = await db.select({ ref: schema.transactions.ref }).from(schema.transactions).where(eq(schema.transactions.id, id)).limit(1);
  return tx ? loadTxFor(tx.ref, me) : null;
}

/** Muda o estado só se ainda estiver no estado esperado (evita corridas e cliques duplos). */
export async function transition(txId: string, from: TxStatus | TxStatus[], to: TxStatus) {
  const list = Array.isArray(from) ? from : [from];
  const r = await db.update(schema.transactions).set({ status: to, updatedAt: new Date() })
    .where(and(eq(schema.transactions.id, txId), inArray(schema.transactions.status, list)))
    .returning({ id: schema.transactions.id });
  return r.length === 1;
}

export async function event(txId: string, actorId: string | null, type: "message" | "system", body: string, fileId?: string) {
  await db.insert(schema.txEvents).values({ txId, actorId, type, body, fileId: fileId ?? null });
}

export async function notify(userIds: (string | null | undefined)[], txId: string | null, text: string) {
  const ids = [...new Set(userIds.filter((x): x is string => !!x))];
  if (ids.length) await db.insert(schema.notifications).values(ids.map((userId) => ({ userId, txId, text })));
}

export async function adminUserIds() {
  const emails = adminEmails();
  if (!emails.length) return [];
  const rows = await db.select({ id: schema.users.id }).from(schema.users)
    .where(and(inArray(sql`lower(${schema.users.email})`, emails), sql`${schema.users.googleSub} is not null`));
  return rows.map((r) => r.id);
}

export async function latestAgreement(txId: string) {
  const [a] = await db.select().from(schema.agreements).where(eq(schema.agreements.txId, txId))
    .orderBy(desc(schema.agreements.version)).limit(1);
  return a ?? null;
}

export async function currentInvoice(txId: string) {
  const [i] = await db.select().from(schema.invoices).where(eq(schema.invoices.txId, txId))
    .orderBy(desc(schema.invoices.createdAt)).limit(1);
  return i ?? null;
}

export async function settings() {
  const [s] = await db.select().from(schema.platformSettings).where(eq(schema.platformSettings.id, 1)).limit(1);
  return s ?? { id: 1, commissionBps: 2000, commissionPayer: "seller" as const, paymentDeadlineHours: 48, allowManualPayments: true, updatedAt: new Date() };
}
