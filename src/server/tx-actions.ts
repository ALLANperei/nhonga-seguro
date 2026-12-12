"use server";

import { ADMIN_ONLY } from "@/lib/roles";
import { kindById } from "@/lib/nhonga-kinds";
import { rihaEnabled } from "@/lib/env";
import { isAdminAccount } from "./avatar";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { and, eq, isNull, sql, desc } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { parseMznToCents, formatMzn } from "@/lib/money";
import { sha256, randomToken } from "@/lib/crypto";
import { computeInvoice, CAN, DISPUTE_REASONS, PROVIDER_LABEL, type TxStatus } from "@/lib/tx-rules";
import { currentUser } from "./session";
import { audit } from "./audit";
import { clientIp } from "./request";
import { hit } from "./throttle";
import { readUpload, storeFile } from "./files";
import { type FormState, str } from "./forms";
import { adminUserIds, currentInvoice, event, latestAgreement, loadTxById, nextRef, notify, settings, transition } from "./tx";

const MAX_TX_CENTS = 10_000_000_00; // 10 milhões MT por transação (acima disto: contactar o apoio)

async function me() {
  const u = await currentUser();
  if (!u) redirect("/entrar");
  return u;
}
const done = (ref: string, notice?: string): FormState => { revalidatePath(`/t/${ref}`); return { notice }; };
const amountField = (raw: string) => {
  const c = parseMznToCents(raw);
  if (c === null || c < 100) return { error: "Indique um valor válido em MT (ex.: 15 000)." };
  if (c > MAX_TX_CENTS) return { error: "Valor acima do limite por transação. Contacte o apoio." };
  return { cents: c };
};

// ---------------- Iniciar Nhonga ----------------
const createSchema = z.object({
  role: z.enum(["buyer", "seller"]),
  title: z.string().trim().min(5, "Descreva o produto ou serviço (mín. 5 caracteres).").max(120),
  description: z.string().trim().min(10, "Dê mais detalhes (mín. 10 caracteres).").max(3000),
  deliveryTerms: z.string().trim().min(10, "Explique como será a entrega (mín. 10 caracteres).").max(2000),
  deliveryDays: z.coerce.number().int().min(1, "Mínimo 1 dia.").max(90, "Máximo 90 dias."),
  specialTerms: z.string().trim().max(2000).default(""),
  counterpart: z.string().trim().toLowerCase().max(31).transform((s) => s.replace(/^@/, "")),
  listingId: z.string().uuid().optional().or(z.literal("")),
  kind: z.string().refine((k) => !!kindById(k), "Escolha o que está a comprar ou vender."),
  paymentMethod: z.enum(["mpesa", "emola", "mcash", "bim"], "Escolha o método de pagamento."),
});

export async function createTxAction(_: FormState, fd: FormData): Promise<FormState> {
  const user = await me();
  if (user.isAdmin) return { error: ADMIN_ONLY };
  const values = Object.fromEntries(["role", "title", "description", "deliveryTerms", "deliveryDays", "specialTerms", "counterpart", "listingId", "amount", "kind", "paymentMethod", "details", "accept"]
    .map((k) => [k, str(fd, k, 3500)]));
  if (values.listingId) values.role = "buyer";
  const fieldErrors: Record<string, string> = {};
  const parsed = createSchema.safeParse(values);
  if (!parsed.success) for (const i of parsed.error.issues) fieldErrors[String(i.path[0])] ??= i.message;
  const amt = amountField(values.amount);
  if (amt.error) fieldErrors.amount = amt.error;
  if (values.accept !== "on") fieldErrors.accept = "Tem de aceitar os termos para criar a Nhonga.";
  if (values.paymentMethod === "bim" && !rihaEnabled()) fieldErrors.paymentMethod = "O BIM só está disponível com o pagamento automático.";
  // Respostas próprias do tipo escolhido (passo 4).
  const kind = kindById(values.kind);
  const answers: Record<string, string> = {};
  if (kind) {
    let raw: Record<string, unknown> = {};
    try { raw = JSON.parse(values.details || "{}"); } catch { raw = {}; }
    for (const q of kind.questions) {
      const v = typeof raw[q.key] === "string" ? (raw[q.key] as string).trim().slice(0, 300) : "";
      if (q.required && !v) fieldErrors[`d_${q.key}`] = `Responda: ${q.label}`;
      if (q.type === "percent" && v && !/^(100|[1-9]?\d)$/.test(v.replace("%", ""))) fieldErrors[`d_${q.key}`] = "Indique uma percentagem de 0 a 100.";
      if (q.type === "yesno" && v && !["sim", "nao"].includes(v)) fieldErrors[`d_${q.key}`] = "Escolha Sim ou Não.";
      if (v) answers[q.key] = q.type === "percent" ? v.replace("%", "") : v;
    }
  }
  if (Object.keys(fieldErrors).length || !parsed.success || !amt.cents) return { fieldErrors, values };
  const d = parsed.data;

  let counterpartId: string | null = null;
  let listingId: string | null = null;
  let role = d.role;
  if (d.listingId) {
    const [l] = await db.select({ id: schema.listings.id, sellerId: schema.listings.sellerId, status: schema.listings.status })
      .from(schema.listings).where(eq(schema.listings.id, d.listingId)).limit(1);
    if (!l || l.status !== "published") return { error: "Este anúncio já não está disponível.", values };
    if (l.sellerId === user.id) return { error: "Não pode iniciar uma Nhonga no seu próprio anúncio.", values };
    listingId = l.id; counterpartId = l.sellerId; role = "buyer";
  } else if (d.counterpart) {
    const [c] = await db.select({ id: schema.users.id, status: schema.users.status, email: schema.users.email, googleSub: schema.users.googleSub }).from(schema.users)
      .where(sql`lower(${schema.users.username}) = ${d.counterpart}`).limit(1);
    if (!c || c.status !== "active") return { fieldErrors: { counterpart: "Não encontrámos este nome de utilizador." }, values };
    if (isAdminAccount(c)) return { fieldErrors: { counterpart: "Não é possível negociar com a conta da administração." }, values };
    if (c.id === user.id) return { fieldErrors: { counterpart: "Não pode negociar consigo mesmo." }, values };
    counterpartId = c.id;
  }
  const t = await hit(`tx:create:${user.id}`, { limit: 20, windowSec: 86400, lockSec: 86400 });
  if (!t.allowed) return { error: "Atingiu o limite de transações por dia.", values };

  const s = await settings();
  const ref = await nextRef();
  const token = counterpartId ? null : randomToken(24);
  const [tx] = await db.insert(schema.transactions).values({
    ref, listingId, createdBy: user.id, title: d.title, description: d.description,
    buyerId: role === "buyer" ? user.id : counterpartId, sellerId: role === "seller" ? user.id : counterpartId,
    status: "invitation_pending", inviteTokenHash: token ? sha256(token) : null,
    kind: d.kind, details: answers, paymentMethod: d.paymentMethod,
  }).returning({ id: schema.transactions.id });
  await db.insert(schema.agreements).values({
    txId: tx.id, version: 1, amountCents: amt.cents, commissionBps: s.commissionBps, commissionPayer: s.commissionPayer,
    deliveryTerms: d.deliveryTerms, deliveryDays: d.deliveryDays, specialTerms: d.specialTerms, createdBy: user.id,
    buyerAcceptedAt: role === "buyer" ? new Date() : null, sellerAcceptedAt: role === "seller" ? new Date() : null,
  });
  await event(tx.id, user.id, "system", `Nhonga iniciada por ${user.displayName} como ${role === "buyer" ? "comprador" : "vendedor"}. Proposta v1: ${formatMzn(amt.cents)}.`);
  if (counterpartId) await notify([counterpartId], tx.id, `Recebeste um convite para uma transação: ${d.title} (${ref}).`);
  await audit({ actorUserId: user.id, action: "tx.created", entityType: "transaction", entityId: tx.id, ip: await clientIp() });
  redirect(token ? `/t/${ref}?convite=${token}` : `/t/${ref}`);
}

// ---------------- Convite ----------------
export async function respondInviteAction(_: FormState, fd: FormData): Promise<FormState> {
  const user = await me();
  if (user.isAdmin) return { error: ADMIN_ONLY };
  const accept = str(fd, "decision", 10) === "aceitar";
  const token = str(fd, "token", 100);
  let txId: string;
  let ref: string;
  if (token) {
    const [tx] = await db.select().from(schema.transactions).where(eq(schema.transactions.inviteTokenHash, sha256(token))).limit(1);
    if (!tx || tx.status !== "invitation_pending") return { error: "Este convite já não é válido." };
    if (tx.createdBy === user.id) return { error: "Este é o seu próprio convite. Envie o link à outra pessoa." };
    if (!accept) {
      if (!(await transition(tx.id, "invitation_pending", "cancelled"))) return { error: "Este convite já não é válido." };
      await event(tx.id, user.id, "system", "Convite recusado.");
      await notify([tx.createdBy], tx.id, `O convite ${tx.ref} foi recusado.`);
      redirect("/transacoes");
    }
    // Ocupa o lugar livre (comprador ou vendedor) de forma atómica e invalida o link.
    const col = tx.buyerId ? "seller_id" : "buyer_id";
    const r = await db.execute(sql`update transactions set ${sql.raw(col)} = ${user.id}, invite_token_hash = null, status = 'negotiation', updated_at = now()
      where id = ${tx.id} and status = 'invitation_pending' and ${sql.raw(col)} is null returning id`);
    if (r.rows.length !== 1) return { error: "Este convite já foi usado." };
    txId = tx.id; ref = tx.ref;
  } else {
    const loaded = await loadTxById(str(fd, "txId", 40), user);
    if (!loaded || loaded.role === "admin" || loaded.tx.createdBy === user.id) return { error: "Convite não encontrado." };
    txId = loaded.tx.id; ref = loaded.tx.ref;
    if (!(await transition(txId, "invitation_pending", accept ? "negotiation" : "cancelled"))) return { error: "Este convite já não está pendente." };
    if (!accept) {
      await event(txId, user.id, "system", "Convite recusado.");
      await notify([loaded.tx.createdBy], txId, `O convite ${ref} foi recusado.`);
      return done(ref);
    }
  }
  const [tx] = await db.select().from(schema.transactions).where(eq(schema.transactions.id, txId)).limit(1);
  await event(txId, user.id, "system", `${user.displayName} aceitou o convite. A sala está ativa.`);
  await notify([tx.createdBy], txId, `O outro participante aceitou o convite (${ref}).`);
  await audit({ actorUserId: user.id, action: "tx.invite_accepted", entityType: "transaction", entityId: txId, ip: await clientIp() });
  redirect(`/t/${ref}`);
}

// ---------------- Acordo ----------------
const proposeSchema = z.object({
  deliveryTerms: z.string().trim().min(10, "Explique a entrega (mín. 10 caracteres).").max(2000),
  deliveryDays: z.coerce.number().int().min(1).max(90),
  specialTerms: z.string().trim().max(2000).default(""),
});

export async function proposeAgreementAction(_: FormState, fd: FormData): Promise<FormState> {
  const user = await me();
  const l = await loadTxById(str(fd, "txId", 40), user);
  if (!l || l.role === "admin") return { error: "Transação não encontrada." };
  if (!(CAN.propose as TxStatus[]).includes(l.tx.status)) return { error: "Já não é possível alterar o acordo nesta fase." };
  const values = { amount: str(fd, "amount", 30), deliveryTerms: str(fd, "deliveryTerms", 2100), deliveryDays: str(fd, "deliveryDays", 5), specialTerms: str(fd, "specialTerms", 2100) };
  const p = proposeSchema.safeParse(values);
  const amt = amountField(values.amount);
  if (!p.success || amt.error) {
    const fe: Record<string, string> = {};
    if (amt.error) fe.amount = amt.error;
    if (!p.success) for (const i of p.error.issues) fe[String(i.path[0])] ??= i.message;
    return { fieldErrors: fe, values };
  }
  const prev = await latestAgreement(l.tx.id);
  const s = await settings();
  try {
    await db.insert(schema.agreements).values({
      txId: l.tx.id, version: (prev?.version ?? 0) + 1, amountCents: amt.cents!, commissionBps: s.commissionBps, commissionPayer: s.commissionPayer,
      deliveryTerms: p.data.deliveryTerms, deliveryDays: p.data.deliveryDays, specialTerms: p.data.specialTerms, createdBy: user.id,
      buyerAcceptedAt: l.role === "buyer" ? new Date() : null, sellerAcceptedAt: l.role === "seller" ? new Date() : null,
    });
  } catch {
    return { error: "O acordo mudou entretanto. Atualize a página.", values };
  }
  const v = (prev?.version ?? 0) + 1;
  await event(l.tx.id, user.id, "system", `${user.displayName} propôs a versão ${v} do acordo: ${formatMzn(amt.cents!)}, entrega em ${p.data.deliveryDays} dia(s).`);
  await notify([l.role === "buyer" ? l.tx.sellerId : l.tx.buyerId], l.tx.id, `Uma nova proposta foi enviada (${l.tx.ref}).`);
  return done(l.tx.ref, `Versão ${v} enviada. Aguarda a aceitação da outra parte.`);
}

export async function respondAgreementAction(_: FormState, fd: FormData): Promise<FormState> {
  const user = await me();
  const l = await loadTxById(str(fd, "txId", 40), user);
  if (!l || l.role === "admin") return { error: "Transação não encontrada." };
  if (l.tx.status !== "negotiation") return { error: "O acordo já não está em negociação." };
  const a = await latestAgreement(l.tx.id);
  if (!a || a.id !== str(fd, "agreementId", 40) || a.rejectedAt) return { error: "Esta versão já não é a atual. Atualize a página." };
  const col = l.role === "buyer" ? schema.agreements.buyerAcceptedAt : schema.agreements.sellerAcceptedAt;
  if (str(fd, "decision", 10) !== "rejeitar" && str(fd, "rules", 5) !== "on") return { fieldErrors: { rules: "Confirme que leu as regras de segurança." } };

  if (str(fd, "decision", 10) === "rejeitar") {
    const reason = str(fd, "reason", 500).trim();
    await db.update(schema.agreements).set({ rejectedAt: new Date(), rejectedBy: user.id })
      .where(and(eq(schema.agreements.id, a.id), isNull(schema.agreements.rejectedAt)));
    await event(l.tx.id, user.id, "system", `${user.displayName} rejeitou a versão ${a.version} do acordo.${reason ? ` Motivo: ${reason}` : ""}`);
    await notify([l.role === "buyer" ? l.tx.sellerId : l.tx.buyerId], l.tx.id, `O acordo v${a.version} foi rejeitado (${l.tx.ref}).`);
    return done(l.tx.ref, "Acordo rejeitado. Pode propor outra versão.");
  }

  if (l.role === "seller") {
    const [u] = await db.select({ p: schema.users.contactPhone }).from(schema.users).where(eq(schema.users.id, user.id)).limit(1);
    if (!u?.p) return { error: "Antes de aceitar, indique no seu perfil o número M-Pesa ou e-Mola onde quer receber o pagamento." };
  }
  const upd = await db.update(schema.agreements).set(l.role === "buyer" ? { buyerAcceptedAt: new Date() } : { sellerAcceptedAt: new Date() })
    .where(and(eq(schema.agreements.id, a.id), isNull(col), isNull(schema.agreements.rejectedAt))).returning();
  if (upd.length !== 1) return { error: "Já tinha aceitado esta versão." };
  const acc = upd[0];
  await event(l.tx.id, user.id, "system", `${user.displayName} aceitou a versão ${a.version} do acordo.`);
  await audit({ actorUserId: user.id, action: "agreement.accepted", entityType: "agreement", entityId: a.id, metadata: { version: a.version, role: l.role }, ip: await clientIp() });

  if (acc.buyerAcceptedAt && acc.sellerAcceptedAt && (await transition(l.tx.id, "negotiation", "awaiting_payment"))) {
    const s = await settings();
    const inv = computeInvoice(acc.amountCents, acc.commissionBps, acc.commissionPayer);
    await db.insert(schema.invoices).values({ txId: l.tx.id, agreementId: acc.id, ...inv, dueAt: new Date(Date.now() + s.paymentDeadlineHours * 3600_000) });
    await event(l.tx.id, null, "system", `Acordo v${acc.version} aceite por ambas as partes. Foi gerada uma fatura de ${formatMzn(inv.totalCents)}.`);
    await notify([l.tx.buyerId, l.tx.sellerId], l.tx.id, `O acordo foi aceite por ambas as partes. Foi gerada uma fatura (${l.tx.ref}).`);
  } else {
    await notify([l.role === "buyer" ? l.tx.sellerId : l.tx.buyerId], l.tx.id, `O outro participante aceitou o acordo v${a.version}. Falta a sua aceitação (${l.tx.ref}).`);
  }
  return done(l.tx.ref);
}

// ---------------- Mensagens ----------------
export async function sendMessageAction(_: FormState, fd: FormData): Promise<FormState> {
  const user = await me();
  const l = await loadTxById(str(fd, "txId", 40), user);
  if (!l) return { error: "Transação não encontrada." };
  const body = str(fd, "body", 2100).trim();
  if (!body) return {};
  if (body.length > 2000) return { error: "Mensagem demasiado longa (máx. 2000 caracteres)." };
  const t = await hit(`msg:${user.id}`, { limit: 60, windowSec: 300, lockSec: 300 });
  if (!t.allowed) return { error: "Está a enviar mensagens demasiado depressa. Aguarde um pouco." };
  await event(l.tx.id, user.id, "message", l.role === "admin" ? `[Equipa Nhonga] ${body}` : body);
  const others = l.role === "admin" ? [l.tx.buyerId, l.tx.sellerId] : [l.role === "buyer" ? l.tx.sellerId : l.tx.buyerId];
  await notify(others, l.tx.id, `Nova mensagem em ${l.tx.ref}.`);
  revalidatePath(`/t/${l.tx.ref}`);
  return { notice: "" };
}

// ---------------- Pagamento ----------------
const paySchema = z.object({
  provider: z.enum(["mpesa", "emola", "mcash"], { message: "Escolha o método." }),
  providerRef: z.string().trim().toUpperCase().regex(/^[A-Z0-9.\-]{6,30}$/, "Referência inválida (veja a SMS de confirmação)."),
  paidAt: z.string().trim().min(4, "Indique a data e hora aproximada.").max(40),
});

export async function submitPaymentAction(_: FormState, fd: FormData): Promise<FormState> {
  const user = await me();
  const l = await loadTxById(str(fd, "txId", 40), user);
  if (!l || l.role !== "buyer") return { error: "Só o comprador pode submeter o pagamento." };
  if (l.tx.status !== "awaiting_payment") return { error: "Esta transação não está a aguardar pagamento." };
  const values = { provider: str(fd, "provider", 10), providerRef: str(fd, "providerRef", 40), paidAt: str(fd, "paidAt", 50), amount: str(fd, "amount", 30) };
  const fe: Record<string, string> = {};
  const p = paySchema.safeParse(values);
  if (!p.success) for (const i of p.error.issues) fe[String(i.path[0])] ??= i.message;
  const inv = await currentInvoice(l.tx.id);
  if (!inv) return { error: "Fatura não encontrada." };
  const amt = parseMznToCents(values.amount);
  if (amt === null) fe.amount = "Indique o valor que transferiu.";
  else if (amt !== inv.totalCents) fe.amount = `O valor tem de ser exatamente ${formatMzn(inv.totalCents)}.`;
  const file = await readUpload(fd.get("receipt"));
  if (file.ok === "empty") fe.receipt = "Anexe a captura de ecrã ou o recibo.";
  else if (file.ok === false) fe.receipt = file.error;
  if (Object.keys(fe).length || !p.success || file.ok !== true || amt === null) return { fieldErrors: fe, values };

  const [dest] = await db.select().from(schema.paymentDestinations)
    .where(and(eq(schema.paymentDestinations.provider, p.data.provider), eq(schema.paymentDestinations.active, 1))).limit(1);
  if (!dest) return { fieldErrors: { provider: "Este método não está disponível." }, values };
  const t = await hit(`pay:${user.id}`, { limit: 10, windowSec: 3600, lockSec: 3600 });
  if (!t.allowed) return { error: "Demasiadas submissões. Tente mais tarde.", values };

  const stored = await storeFile(l.tx.id, user.id, "receipt", file);
  const dupFile = await db.select({ id: schema.files.id }).from(schema.files)
    .where(and(eq(schema.files.sha256, stored.sha256), eq(schema.files.kind, "receipt"), sql`${schema.files.id} <> ${stored.id}`)).limit(1);
  try {
    await db.insert(schema.payments).values({
      txId: l.tx.id, invoiceId: inv.id, provider: p.data.provider, destinationId: dest.id, providerRef: p.data.providerRef,
      amountCents: amt, paidAtText: p.data.paidAt, receiptFileId: stored.id, submittedBy: user.id,
      reviewNote: dupFile.length ? "ATENÇÃO: o mesmo ficheiro de comprovativo já foi usado noutro pagamento." : null,
    });
  } catch {
    return { fieldErrors: { providerRef: "Esta referência já foi submetida." }, values };
  }
  if (!(await transition(l.tx.id, "awaiting_payment", "payment_under_review"))) return { error: "O estado mudou. Atualize a página." };
  await event(l.tx.id, user.id, "system", `O comprador submeteu um comprovativo ${PROVIDER_LABEL[p.data.provider]} (ref. ${p.data.providerRef}). O pagamento está em verificação.`, stored.id);
  await notify([l.tx.sellerId], l.tx.id, `O comprador submeteu um comprovativo. O pagamento está em verificação (${l.tx.ref}).`);
  await notify(await adminUserIds(), l.tx.id, `Novo comprovativo para verificar: ${l.tx.ref}.`);
  await audit({ actorUserId: user.id, action: "payment.submitted", entityType: "transaction", entityId: l.tx.id, ip: await clientIp() });
  redirect(`/t/${l.tx.ref}`);
}

// ---------------- Entrega e confirmação ----------------
export async function submitDeliveryAction(_: FormState, fd: FormData): Promise<FormState> {
  const user = await me();
  const l = await loadTxById(str(fd, "txId", 40), user);
  if (!l || l.role !== "seller") return { error: "Só o vendedor pode submeter a entrega." };
  const note = str(fd, "note", 2100).trim();
  if (note.length < 10) return { fieldErrors: { note: "Descreva o que entregou (mín. 10 caracteres)." } };
  const file = await readUpload(fd.get("evidence"));
  if (file.ok === false) return { fieldErrors: { evidence: file.error } };
  if (!(await transition(l.tx.id, "execution", "delivery_submitted"))) return { error: "Só pode entregar depois de o pagamento ser confirmado." };
  const stored = file.ok === true ? await storeFile(l.tx.id, user.id, "delivery", file) : null;
  await event(l.tx.id, user.id, "system", `O vendedor submeteu a entrega: ${note}`, stored?.id);
  await notify([l.tx.buyerId], l.tx.id, `O vendedor submeteu a entrega. Confirme se recebeu (${l.tx.ref}).`);
  return done(l.tx.ref);
}

export async function confirmDeliveryAction(_: FormState, fd: FormData): Promise<FormState> {
  const user = await me();
  const l = await loadTxById(str(fd, "txId", 40), user);
  if (!l || l.role !== "buyer") return { error: "Só o comprador pode confirmar." };
  if (!(await transition(l.tx.id, "delivery_submitted", "release_pending"))) return { error: "Não há entrega para confirmar." };
  await event(l.tx.id, user.id, "system", "O comprador confirmou a receção. A equipa Nhonga vai transferir o valor ao vendedor.");
  await notify([l.tx.sellerId], l.tx.id, `O comprador confirmou a receção. O pagamento vai ser libertado (${l.tx.ref}).`);
  await notify(await adminUserIds(), l.tx.id, `Libertar pagamento ao vendedor: ${l.tx.ref}.`);
  await audit({ actorUserId: user.id, action: "delivery.confirmed", entityType: "transaction", entityId: l.tx.id, ip: await clientIp() });
  return done(l.tx.ref);
}

// ---------------- Cancelar / reembolso / disputa ----------------
export async function cancelAction(_: FormState, fd: FormData): Promise<FormState> {
  const user = await me();
  const l = await loadTxById(str(fd, "txId", 40), user);
  if (!l || l.role === "admin") return { error: "Transação não encontrada." };
  const reason = str(fd, "reason", 500).trim();
  if (reason.length < 5) return { fieldErrors: { reason: "Indique o motivo." } };
  if ((CAN.cancelBeforePayment as TxStatus[]).includes(l.tx.status)) {
    if (!(await transition(l.tx.id, CAN.cancelBeforePayment as TxStatus[], "cancelled"))) return { error: "O estado mudou. Atualize a página." };
    await event(l.tx.id, user.id, "system", `Transação cancelada antes do pagamento. Motivo: ${reason}`);
  } else if (l.role === "buyer" && (CAN.buyerCancelForRefund as TxStatus[]).includes(l.tx.status)) {
    if (!(await transition(l.tx.id, "execution", "refund_pending"))) return { error: "O estado mudou. Atualize a página." };
    await event(l.tx.id, user.id, "system", `O comprador cancelou antes da entrega. Foi solicitado um reembolso total, sem comissão. Motivo: ${reason}`);
    await notify(await adminUserIds(), l.tx.id, `Reembolso solicitado: ${l.tx.ref}.`);
  } else {
    return { error: "Nesta fase não é possível cancelar. Se houver um problema, abra uma disputa." };
  }
  await notify([l.role === "buyer" ? l.tx.sellerId : l.tx.buyerId], l.tx.id, `A transação ${l.tx.ref} foi cancelada.`);
  await audit({ actorUserId: user.id, action: "tx.cancelled", entityType: "transaction", entityId: l.tx.id, metadata: { reason }, ip: await clientIp() });
  return done(l.tx.ref);
}

export async function openDisputeAction(_: FormState, fd: FormData): Promise<FormState> {
  const user = await me();
  const l = await loadTxById(str(fd, "txId", 40), user);
  if (!l || l.role === "admin") return { error: "Transação não encontrada." };
  const reason = str(fd, "reason", 80);
  const details = str(fd, "details", 3100).trim();
  if (!(DISPUTE_REASONS as readonly string[]).includes(reason)) return { fieldErrors: { reason: "Escolha um motivo." } };
  if (details.length < 20) return { fieldErrors: { details: "Explique o que aconteceu (mín. 20 caracteres)." } };
  const file = await readUpload(fd.get("evidence"));
  if (file.ok === false) return { fieldErrors: { evidence: file.error } };
  const prev = l.tx.status;
  if (!(CAN.dispute as TxStatus[]).includes(prev) || !(await transition(l.tx.id, CAN.dispute as TxStatus[], "dispute_open")))
    return { error: "Nesta fase não é possível abrir uma disputa." };
  await db.insert(schema.disputes).values({ txId: l.tx.id, openedBy: user.id, reason, details, previousStatus: prev });
  const stored = file.ok === true ? await storeFile(l.tx.id, user.id, "dispute", file) : null;
  await event(l.tx.id, user.id, "system", `Foi aberta uma disputa: ${reason}. ${details}`, stored?.id);
  await notify([l.tx.buyerId, l.tx.sellerId].filter((x) => x !== user.id), l.tx.id, `Foi aberta uma disputa (${l.tx.ref}).`);
  await notify(await adminUserIds(), l.tx.id, `Disputa aberta: ${l.tx.ref}.`);
  return done(l.tx.ref);
}

// ================= Administração =================
async function admin() {
  const u = await me();
  if (!u.isAdmin) throw new Error("Sem permissão");
  return u;
}

export async function reviewPaymentAction(_: FormState, fd: FormData): Promise<FormState> {
  const a = await admin();
  const [pay] = await db.select().from(schema.payments).where(eq(schema.payments.id, str(fd, "paymentId", 40))).limit(1);
  if (!pay || pay.status !== "submitted") return { error: "Este pagamento já foi revisto." };
  const [tx] = await db.select().from(schema.transactions).where(eq(schema.transactions.id, pay.txId)).limit(1);
  const confirm = str(fd, "decision", 10) === "confirmar";
  const note = str(fd, "note", 500).trim();
  if (!confirm && note.length < 5) return { fieldErrors: { note: "Explique ao comprador porque foi rejeitado." } };
  if (confirm && str(fd, "checked", 5) !== "on") return { fieldErrors: { checked: "Confirme que viu o dinheiro na conta oficial." } };
  const r = await db.update(schema.payments).set({ status: confirm ? "confirmed" : "rejected", reviewedBy: a.id, reviewedAt: new Date(), reviewNote: note || pay.reviewNote })
    .where(and(eq(schema.payments.id, pay.id), eq(schema.payments.status, "submitted"))).returning({ id: schema.payments.id });
  if (r.length !== 1) return { error: "Este pagamento já foi revisto." };
  if (confirm) {
    await transition(tx.id, "payment_under_review", "execution");
    await event(tx.id, a.id, "system", "Pagamento confirmado pela equipa Nhonga. Já pode iniciar a execução da transação.");
    await notify([tx.sellerId], tx.id, `Pagamento confirmado. Já pode iniciar a execução da transação (${tx.ref}).`);
    await notify([tx.buyerId], tx.id, `O pagamento foi confirmado (${tx.ref}).`);
  } else {
    await transition(tx.id, "payment_under_review", "awaiting_payment");
    await event(tx.id, a.id, "system", `Pagamento rejeitado pela equipa Nhonga. Motivo: ${note}`);
    await notify([tx.buyerId], tx.id, `O pagamento foi rejeitado (${tx.ref}). Motivo: ${note}`);
  }
  await audit({ actorUserId: a.id, action: confirm ? "payment.confirmed" : "payment.rejected", entityType: "payment", entityId: pay.id, metadata: { note }, ip: await clientIp() });
  return done(tx.ref);
}

export async function decideDisputeAction(_: FormState, fd: FormData): Promise<FormState> {
  const a = await admin();
  const [d] = await db.select().from(schema.disputes).where(eq(schema.disputes.id, str(fd, "disputeId", 40))).limit(1);
  if (!d || d.status !== "open") return { error: "Disputa já resolvida." };
  const decision = str(fd, "decision", 10) === "reembolso" ? "refund" : "release";
  const note = str(fd, "note", 2000).trim();
  if (note.length < 20) return { fieldErrors: { note: "Escreva a fundamentação da decisão (mín. 20 caracteres)." } };
  const [tx] = await db.select().from(schema.transactions).where(eq(schema.transactions.id, d.txId)).limit(1);
  if (!(await transition(tx.id, "dispute_open", decision === "refund" ? "refund_pending" : "release_pending"))) return { error: "O estado mudou." };
  await db.update(schema.disputes).set({ status: "resolved", decision, decisionNote: note, decidedBy: a.id, decidedAt: new Date() }).where(eq(schema.disputes.id, d.id));
  await event(tx.id, a.id, "system", `Decisão da disputa: ${decision === "refund" ? "reembolso ao comprador" : "pagamento ao vendedor"}. Fundamentação: ${note}`);
  await notify([tx.buyerId, tx.sellerId], tx.id, `A disputa ${tx.ref} foi decidida.`);
  await audit({ actorUserId: a.id, action: "dispute.decided", entityType: "dispute", entityId: d.id, metadata: { decision, note }, ip: await clientIp() });
  return done(tx.ref);
}

export async function recordPayoutAction(_: FormState, fd: FormData): Promise<FormState> {
  const a = await admin();
  const [tx] = await db.select().from(schema.transactions).where(eq(schema.transactions.id, str(fd, "txId", 40))).limit(1);
  if (!tx) return { error: "Transação não encontrada." };
  const kind = tx.status === "release_pending" ? "release" : tx.status === "refund_pending" ? "refund" : null;
  if (!kind) return { error: "Esta transação não tem pagamento a registar." };
  const provider = str(fd, "provider", 10);
  const reference = str(fd, "reference", 70).trim();
  const toNumber = str(fd, "toNumber", 30).trim();
  if (!["mpesa", "emola", "mcash"].includes(provider)) return { fieldErrors: { provider: "Escolha o método." } };
  if (reference.length < 4) return { fieldErrors: { reference: "Indique a referência da transferência." } };
  if (!/^\+?[\d\s]{9,15}$/.test(toNumber)) return { fieldErrors: { toNumber: "Número inválido." } };
  const inv = await currentInvoice(tx.id);
  const [paid] = await db.select().from(schema.payments).where(and(eq(schema.payments.txId, tx.id), eq(schema.payments.status, "confirmed")))
    .orderBy(desc(schema.payments.createdAt)).limit(1);
  if (!inv || !paid) return { error: "Não há pagamento confirmado nesta transação." };
  // Valores calculados pelo servidor a partir da fatura, nunca pelo formulário.
  const amountCents = kind === "release" ? inv.sellerReceivesCents : paid.amountCents;
  const commissionCents = kind === "release" ? paid.amountCents - inv.sellerReceivesCents : 0;
  try {
    await db.insert(schema.payouts).values({
      txId: tx.id, kind, amountCents, commissionCents, provider: provider as "mpesa", toNumber, reference,
      note: str(fd, "note", 500).trim() || null, recordedBy: a.id,
    });
  } catch {
    return { error: "O pagamento desta transação já foi registado." };
  }
  await transition(tx.id, kind === "release" ? "release_pending" : "refund_pending", kind === "release" ? "completed" : "refunded");
  await event(tx.id, a.id, "system", kind === "release"
    ? `Pagamento de ${formatMzn(amountCents)} transferido ao vendedor (ref. ${reference}). Transação concluída.`
    : `Reembolso de ${formatMzn(amountCents)} transferido ao comprador (ref. ${reference}).`);
  await notify([tx.buyerId, tx.sellerId], tx.id, kind === "release" ? `A transação ${tx.ref} foi concluída.` : `O reembolso da transação ${tx.ref} foi feito.`);
  await audit({ actorUserId: a.id, action: `payout.${kind}`, entityType: "transaction", entityId: tx.id, metadata: { amountCents, commissionCents, reference }, ip: await clientIp() });
  return done(tx.ref);
}

export async function reviewListingAction(_: FormState, fd: FormData): Promise<FormState> {
  const a = await admin();
  const id = str(fd, "listingId", 40);
  const publish = str(fd, "decision", 10) === "publicar";
  const note = str(fd, "note", 500).trim();
  if (!publish && note.length < 5) return { error: "Indique o motivo da rejeição." };
  const r = await db.update(schema.listings).set(publish ? { status: "published", publishedAt: new Date(), reviewNote: null } : { status: "rejected", reviewNote: note })
    .where(and(eq(schema.listings.id, id), eq(schema.listings.status, "pending_review"))).returning({ sellerId: schema.listings.sellerId, title: schema.listings.title });
  if (r.length !== 1) return { error: "Anúncio já revisto." };
  await notify([r[0].sellerId], null, publish ? `O seu anúncio "${r[0].title}" foi publicado.` : `O seu anúncio "${r[0].title}" foi rejeitado: ${note}`);
  await audit({ actorUserId: a.id, action: publish ? "listing.published" : "listing.rejected", entityType: "listing", entityId: id, metadata: { note }, ip: await clientIp() });
  revalidatePath("/admin");
  return { notice: publish ? "Publicado." : "Rejeitado." };
}

export async function updateDestinationAction(_: FormState, fd: FormData): Promise<FormState> {
  const a = await admin();
  const id = Number(str(fd, "id", 10));
  const number = str(fd, "number", 30).replace(/\s/g, "");
  const holderName = str(fd, "holderName", 120).trim();
  const instructions = str(fd, "instructions", 1000).trim();
  if (!/^\+?258?8[2-7]\d{7}$/.test(number) && !/^8[2-7]\d{7}$/.test(number)) return { error: "Número inválido." };
  if (holderName.length < 3) return { error: "Indique o nome do titular, como aparece no M-Pesa/e-Mola." };
  await db.update(schema.paymentDestinations).set({ number, holderName, instructions, active: str(fd, "active", 5) === "on" ? 1 : 0, updatedAt: new Date() })
    .where(eq(schema.paymentDestinations.id, id));
  await audit({ actorUserId: a.id, action: "payment_destination.updated", entityType: "payment_destination", entityId: String(id), metadata: { number, holderName }, ip: await clientIp() });
  revalidatePath("/admin/configuracao");
  return { notice: "Guardado." };
}

export async function updateSettingsAction(_: FormState, fd: FormData): Promise<FormState> {
  const a = await admin();
  const pct = Number(str(fd, "commissionPct", 6).replace(",", "."));
  const payer = str(fd, "commissionPayer", 10);
  const hours = Number(str(fd, "paymentDeadlineHours", 5));
  if (!Number.isFinite(pct) || pct < 0 || pct > 50) return { error: "Comissão entre 0 e 50%." };
  if (!["seller", "buyer", "split"].includes(payer)) return { error: "Escolha quem paga." };
  if (!Number.isInteger(hours) || hours < 1 || hours > 168) return { error: "Prazo entre 1 e 168 horas." };
  await db.update(schema.platformSettings).set({ commissionBps: Math.round(pct * 100), commissionPayer: payer as "seller", paymentDeadlineHours: hours, updatedAt: new Date() })
    .where(eq(schema.platformSettings.id, 1));
  await audit({ actorUserId: a.id, action: "settings.updated", entityType: "settings", entityId: "1", metadata: { pct, payer, hours }, ip: await clientIp() });
  revalidatePath("/admin/configuracao");
  return { notice: "Guardado. Só se aplica a acordos novos." };
}

export async function updatePaymentModeAction(_: FormState, fd: FormData): Promise<FormState> {
  const a = await admin();
  const allow = str(fd, "allowManual", 5) === "on";
  await db.update(schema.platformSettings).set({ allowManualPayments: allow, updatedAt: new Date() }).where(eq(schema.platformSettings.id, 1));
  await audit({ actorUserId: a.id, action: "settings.payment_mode", entityType: "settings", entityId: "1", metadata: { allowManual: allow }, ip: await clientIp() });
  revalidatePath("/admin/configuracao");
  return { notice: allow ? "Pagamento manual (comprovativo) disponível como alternativa." : "Só pagamento automático pelo RIHA." };
}

export async function markNotificationsReadAction() {
  const user = await me();
  await db.update(schema.notifications).set({ readAt: new Date() })
    .where(and(eq(schema.notifications.userId, user.id), isNull(schema.notifications.readAt)));
  revalidatePath("/notificacoes");
}
