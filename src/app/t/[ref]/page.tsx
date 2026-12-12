import { Avatar } from "@/components/Avatar";
import { avatarOf } from "@/server/avatar";
import Link from "next/link";
import { notFound } from "next/navigation";
import { and, asc, desc, eq, inArray } from "drizzle-orm";
import { db, schema } from "@/db";
import { requireUser } from "@/server/session";
import { currentInvoice, latestAgreement, loadTxFor } from "@/server/tx";
import {
  cancelAction, confirmDeliveryAction, decideDisputeAction, openDisputeAction, proposeAgreementAction, recordPayoutAction,
  respondAgreementAction, respondInviteAction, reviewPaymentAction, sendMessageAction, submitDeliveryAction,
} from "@/server/tx-actions";
import { ActionForm, FieldError } from "@/components/ActionForm";
import { AutoRefresh } from "@/components/AutoRefresh";
import { CopyButton } from "@/components/CopyButton";
import { Alert, ButtonLink, Card, Pill, inputCls } from "@/components/ui";
import { SafetyBox } from "@/components/SafetyBox";
import { rihaEnabled } from "@/lib/env";
import { formatMzn } from "@/lib/money";
import { formatMzPhone } from "@/lib/phone";
import { fmtDateTime } from "@/lib/dates";
import { env } from "@/lib/env";
import { ReviewForm } from "@/components/ReviewForm";
import { kindById, PAY_METHODS } from "@/lib/nhonga-kinds";
import { Stars } from "@/components/Stars";
import { myReviewFor } from "@/server/reviews";
import { CAN, DISPUTE_REASONS, PROVIDER_LABEL, STATUS_LABEL, STATUS_TONE, type TxStatus } from "@/lib/tx-rules";

export const metadata = { title: "Sala de transação" };

const PAYER = { seller: "paga pelo vendedor", buyer: "paga pelo comprador", split: "dividida entre os dois" } as const;

function Row({ k, v, strong }: { k: string; v: React.ReactNode; strong?: boolean }) {
  return (
    <div className="flex justify-between gap-4 text-sm">
      <span className="text-muted">{k}</span>
      <span className={`text-right break-words ${strong ? "text-base font-extrabold" : "font-semibold"}`}>{v}</span>
    </div>
  );
}

const ta = `${inputCls} h-auto py-3 leading-relaxed`;

export default async function Room({ params, searchParams }: { params: Promise<{ ref: string }>; searchParams: Promise<{ convite?: string; pago?: string }> }) {
  const [{ ref }, sp] = await Promise.all([params, searchParams]);
  const me = await requireUser(`/t/${ref}`);
  const loaded = await loadTxFor(ref, me);
  if (!loaded) notFound();
  const { tx, role } = loaded;
  const st = tx.status as TxStatus;
  const isParty = role !== "admin";

  const [agreement, invoice, events, parties, payments, dispute, payout, versions] = await Promise.all([
    latestAgreement(tx.id),
    currentInvoice(tx.id),
    db.select().from(schema.txEvents).where(eq(schema.txEvents.txId, tx.id)).orderBy(asc(schema.txEvents.id)).limit(300),
    db.select({ id: schema.users.id, name: schema.users.displayName, username: schema.users.username, contactPhone: schema.users.contactPhone,
      avatarVersion: schema.users.avatarVersion, email: schema.users.email, googleSub: schema.users.googleSub })
      .from(schema.users).where(inArray(schema.users.id, [tx.buyerId, tx.sellerId].filter((x): x is string => !!x))),
    db.select().from(schema.payments).where(eq(schema.payments.txId, tx.id)).orderBy(desc(schema.payments.createdAt)),
    db.select().from(schema.disputes).where(and(eq(schema.disputes.txId, tx.id))).orderBy(desc(schema.disputes.createdAt)).limit(1).then((r) => r[0]),
    db.select().from(schema.payouts).where(eq(schema.payouts.txId, tx.id)).limit(1).then((r) => r[0]),
    db.select({ v: schema.agreements.version }).from(schema.agreements).where(eq(schema.agreements.txId, tx.id)),
  ]);
  const name = (id: string | null) => parties.find((p) => p.id === id)?.name ?? "—";
  const buyer = parties.find((p) => p.id === tx.buyerId), seller = parties.find((p) => p.id === tx.sellerId);
  const other = role === "buyer" ? seller : role === "seller" ? buyer : null;
  const myAccepted = agreement && (role === "buyer" ? agreement.buyerAcceptedAt : role === "seller" ? agreement.sellerAcceptedAt : null);
  const pendingPayment = payments.find((p) => p.status === "submitted");
  const myReview = st === "completed" && isParty ? await myReviewFor(tx.id, me.id) : null;
  const inviteLink = sp.convite && /^[A-Za-z0-9_-]{20,64}$/.test(sp.convite) ? `${env().APP_URL}/convite/${sp.convite}` : null;

  return (
    <main className="mx-auto grid max-w-6xl gap-6 px-4 py-8 sm:px-5 lg:grid-cols-[minmax(0,1fr)_380px]">
      <AutoRefresh />
      <div className="flex min-w-0 flex-col gap-5">
        <header className="flex flex-col gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-bold tracking-wider text-muted">{tx.ref}</span>
            <Pill tone={STATUS_TONE[st]}>{STATUS_LABEL[st]}</Pill>
            <Pill tone="muted">{role === "buyer" ? "Você é o comprador" : role === "seller" ? "Você é o vendedor" : "Vista de administração"}</Pill>
          </div>
          <h1 className="text-2xl font-extrabold tracking-tight break-words sm:text-3xl">{tx.title}</h1>
          <div className="flex flex-wrap gap-x-5 gap-y-2 text-sm text-muted">
            {([["Comprador", buyer], ["Vendedor", seller]] as const).map(([k, p]) => (
              <span key={k} className="flex items-center gap-2">
                {p ? <Avatar {...avatarOf({ id: p.id, displayName: p.name, avatarVersion: p.avatarVersion, email: p.email, googleSub: p.googleSub })} size={28} /> : <Avatar name="?" size={28} />}
                <span>{k}: <span className="font-semibold text-snow">{p?.name ?? "—"}</span></span>
              </span>
            ))}
          </div>
        </header>

        {inviteLink && st === "invitation_pending" && (
          <Card className="flex flex-col gap-3 border-brand/40 p-5">
            <p className="font-bold">Envie este link à outra pessoa (por WhatsApp, por exemplo)</p>
            <p className="text-sm text-muted">O link só funciona uma vez. Guarde-o agora: por segurança, não o voltamos a mostrar.</p>
            <div className="flex flex-wrap items-center gap-2">
              <code className="min-w-0 flex-1 truncate rounded-lg bg-ink-800 px-3 py-2.5 text-sm">{inviteLink}</code>
              <CopyButton text={inviteLink} />
            </div>
            <a className="text-sm font-semibold" href={`https://wa.me/?text=${encodeURIComponent(`Convite para negociar com segurança na Nhonga Seguro: ${inviteLink}`)}`} target="_blank" rel="noopener noreferrer">Partilhar no WhatsApp →</a>
          </Card>
        )}

        {st === "completed" && isParty && (
          <Card className="flex flex-col gap-3 p-5">
            <h2 className="text-lg font-bold">{myReview ? "A sua avaliação" : `Avalie ${role === "buyer" ? "o vendedor" : "o comprador"}`}</h2>
            {myReview ? <><Stars value={myReview.rating} />{myReview.comment && <p className="text-sm text-snow">&ldquo;{myReview.comment}&rdquo;</p>}</> : <ReviewForm txId={tx.id} who={other?.name ?? "a outra parte"} />}
          </Card>
        )}
        {sp.pago && role === "buyer" && <Alert kind="ok"><b>Pagamento recebido e confirmado.</b> O dinheiro fica guardado pela Nhonga até confirmar a entrega.</Alert>}
        {/* Próximo passo */}
        <NextStep st={st} role={role} myAccepted={!!myAccepted} hasOther={!!other} auto={rihaEnabled()} />
        {/* Regras de segurança do passo atual */}
        {role === "seller" && ["invitation_pending", "negotiation", "awaiting_payment", "payment_under_review"].includes(st) && <SafetyBox who="seller" pick={[0, 1, 2]} compact />}
        {role === "seller" && st === "execution" && <SafetyBox who="seller" title="Antes de entregar" pick={[1, 0]} />}
        {role === "buyer" && ["invitation_pending", "negotiation"].includes(st) && <SafetyBox who="buyer" pick={[0, 1, 3]} compact />}
        {role === "buyer" && st === "delivery_submitted" && <SafetyBox who="buyer" title="Antes de confirmar a entrega" pick={[2, 3]} />}

        {/* Convite por nome de utilizador */}
        {st === "invitation_pending" && isParty && tx.createdBy !== me.id && (
          <Card className="p-5">
            <p className="mb-3 font-bold">{name(tx.createdBy)} convidou-o para esta transação.</p>
            <div className="flex flex-wrap gap-3">
              <ActionForm action={respondInviteAction} hidden={{ txId: tx.id, decision: "aceitar" }} submit="Aceitar convite" pending="A aceitar…" />
              <ActionForm action={respondInviteAction} hidden={{ txId: tx.id, decision: "recusar" }} submit="Recusar" pending="…" variant="ghost" />
            </div>
          </Card>
        )}

        {/* Linha do tempo e mensagens */}
        <Card className="flex flex-col gap-3 p-4 sm:p-5">
          <h2 className="font-bold">Conversa e registo</h2>
          <p className="text-xs text-muted">Só o que fica registado aqui conta como registo oficial. Nunca partilhe PINs do M-Pesa ou e-Mola.</p>
          <ol className="flex flex-col gap-2.5">
            {events.map((e) => {
              const mine = e.actorId === me.id && e.type === "message";
              if (e.type === "system") return (
                <li key={e.id} className="self-center max-w-full rounded-xl border border-ink-800 bg-ink-950 px-3 py-2 text-center text-[13px] text-snow">
                  {e.body}
                  {e.fileId && <> · <a href={`/api/ficheiros/${e.fileId}`} target="_blank" rel="noopener noreferrer" className="font-semibold">ver anexo</a></>}
                  <span className="block text-[11px] text-muted">{fmtDateTime(e.createdAt)}</span>
                </li>
              );
              return (
                <li key={e.id} className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-[14px] leading-relaxed ${mine ? "self-end rounded-br-md bg-wine" : "self-start rounded-bl-md bg-ink-800"}`}>
                  {!mine && (() => {
                    const p = parties.find((x) => x.id === e.actorId);
                    return (
                      <span className="mb-1 flex items-center gap-1.5 text-xs font-bold text-muted">
                        {p ? <Avatar {...avatarOf({ id: p.id, displayName: p.name, avatarVersion: p.avatarVersion, email: p.email, googleSub: p.googleSub })} size={20} /> : <Avatar name="Nhonga Seguro" brand size={20} />}
                        {p ? p.name : "Equipa Nhonga"}
                      </span>
                    );
                  })()}
                  <span className="whitespace-pre-line break-words">{e.body}</span>
                  <span className="mt-1 block text-right text-[11px] text-white/60">{fmtDateTime(e.createdAt)}</span>
                </li>
              );
            })}
          </ol>
          {st !== "cancelled" && (
            <ActionForm action={sendMessageAction} hidden={{ txId: tx.id }} submit="Enviar" pending="A enviar…" variant="secondary" resetOnSuccess>
              <label htmlFor="body" className="sr-only">Mensagem</label>
              <textarea id="body" name="body" rows={2} maxLength={2000} placeholder="Escrever mensagem" className={ta} />
            </ActionForm>
          )}
        </Card>
      </div>

      <aside className="flex flex-col gap-5">
        {/* Acordo */}
        {agreement && (
          <Card className="flex flex-col gap-3 p-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-bold">Acordo · versão {agreement.version}</h2>
              {agreement.rejectedAt ? <Pill tone="danger">Rejeitado</Pill> : agreement.buyerAcceptedAt && agreement.sellerAcceptedAt ? <Pill tone="ok">Aceite por ambos</Pill> : <Pill tone="pending">Por aceitar</Pill>}
            </div>
            {kindById(tx.kind) && <Row k="O que se negoceia" v={kindById(tx.kind)!.label} />}
            {kindById(tx.kind)?.questions.filter((q) => (tx.details as Record<string, string> | null)?.[q.key]).map((q) => {
              const v = (tx.details as Record<string, string>)[q.key];
              return <Row key={q.key} k={q.short} v={q.type === "yesno" ? (v === "sim" ? "Sim" : "Não") : q.type === "percent" ? `${v}%` : v} />;
            })}
            {tx.paymentMethod && <Row k="Pagamento combinado" v={PAY_METHODS.find((m) => m.id === tx.paymentMethod)?.label ?? tx.paymentMethod} />}
            <Row k="Valor acordado" v={formatMzn(agreement.amountCents)} />
            <Row k="Comissão Nhonga" v={`${agreement.commissionBps / 100}% · ${PAYER[agreement.commissionPayer]}`} />
            <Row k="Prazo de entrega" v={`${agreement.deliveryDays} dia(s) após o pagamento confirmado`} />
            <div className="text-sm"><span className="text-muted">Entrega:</span> <span className="whitespace-pre-line break-words">{agreement.deliveryTerms}</span></div>
            {agreement.specialTerms && <div className="text-sm"><span className="text-muted">Condições especiais:</span> <span className="whitespace-pre-line break-words">{agreement.specialTerms}</span></div>}
            <Row k="Comprador aceitou" v={agreement.buyerAcceptedAt ? fmtDateTime(agreement.buyerAcceptedAt) : "Ainda não"} />
            <Row k="Vendedor aceitou" v={agreement.sellerAcceptedAt ? fmtDateTime(agreement.sellerAcceptedAt) : "Ainda não"} />
            <p className="text-xs text-muted">Cancelamento antes da entrega: reembolso total, sem comissão. Depois da entrega, os problemas seguem o centro de disputas.</p>
            {isParty && st === "negotiation" && !agreement.rejectedAt && !myAccepted && (
              <div className="flex flex-col gap-2 border-t border-line pt-3">
                {role === "seller" && !seller?.contactPhone && <Alert kind="info">Para aceitar, indique primeiro no <Link href="/perfil">seu perfil</Link> o número M-Pesa ou e-Mola onde quer receber.</Alert>}
                <ActionForm action={respondAgreementAction} hidden={{ txId: tx.id, agreementId: agreement.id, decision: "aceitar" }} submit="ACEITAR ACORDO" pending="A aceitar…">
                  <label className="flex items-start gap-2 text-sm text-white">
                    <input type="checkbox" name="rules" className="mt-1 h-4 w-4 accent-[#C6283D]" />
                    <span>Li as <a href="/seguranca" target="_blank" className="font-bold text-brand-bright underline">regras de segurança</a> e vou {role === "seller" ? "entregar só depois de a Nhonga confirmar o pagamento" : "pagar e falar só dentro da Nhonga"}.</span>
                  </label>
                  <FieldError name="rules" />
                </ActionForm>
                <ActionForm action={respondAgreementAction} hidden={{ txId: tx.id, agreementId: agreement.id, decision: "rejeitar" }} submit="REJEITAR ACORDO" pending="…" variant="ghost">
                  <label htmlFor="reason" className="text-[13px] font-semibold">Motivo da rejeição (opcional)</label>
                  <input id="reason" name="reason" maxLength={500} className={inputCls} />
                </ActionForm>
              </div>
            )}
            {isParty && (CAN.propose as TxStatus[]).includes(st) && (
              <details className="border-t border-line pt-3">
                <summary className="cursor-pointer text-sm font-bold">Propor alteração (nova versão)</summary>
                <ActionForm action={proposeAgreementAction} hidden={{ txId: tx.id }} submit="Enviar nova versão" pending="A enviar…" variant="secondary" className="mt-3">
                  <>
                    <label className="text-[13px] font-semibold" htmlFor="p-amount">Valor (MT)</label>
                    <input id="p-amount" name="amount" inputMode="decimal" defaultValue={String(agreement.amountCents / 100)} className={inputCls} />
                    <FieldError name="amount" />
                    <label className="text-[13px] font-semibold" htmlFor="p-days">Prazo de entrega (dias)</label>
                    <input id="p-days" name="deliveryDays" type="number" min={1} max={90} defaultValue={agreement.deliveryDays} className={inputCls} />
                    <label className="text-[13px] font-semibold" htmlFor="p-terms">Condições de entrega</label>
                    <textarea id="p-terms" name="deliveryTerms" rows={3} defaultValue={agreement.deliveryTerms} className={ta} />
                    <FieldError name="deliveryTerms" />
                    <label className="text-[13px] font-semibold" htmlFor="p-special">Condições especiais</label>
                    <textarea id="p-special" name="specialTerms" rows={2} defaultValue={agreement.specialTerms} className={ta} />
                  </>
                </ActionForm>
              </details>
            )}
            <p className="text-xs text-muted">{versions.length} versão(ões) registadas.</p>
          </Card>
        )}

        {/* Fatura */}
        {invoice && (
          <Card className="overflow-hidden">
            <div className="flex items-center justify-between gap-2 bg-[linear-gradient(135deg,var(--color-burgundy),var(--color-ink-900))] px-5 py-3.5">
              <span className="font-bold">Fatura</span>
              <Pill tone={STATUS_TONE[st]}>{STATUS_LABEL[st]}</Pill>
            </div>
            <div className="flex flex-col gap-2.5 p-5">
              <Row k="Referência" v={tx.ref} />
              <Row k="Acordo" v={`Versão ${agreement?.version}`} />
              <Row k="Comissão Nhonga" v={formatMzn(invoice.commissionCents)} />
              <Row k="O vendedor recebe" v={formatMzn(invoice.sellerReceivesCents)} />
              <div className="my-1 h-px bg-line" />
              <Row k="Total a pagar" v={formatMzn(invoice.totalCents)} strong />
              <Row k="Prazo de pagamento" v={fmtDateTime(invoice.dueAt)} />
              {role === "buyer" && st === "awaiting_payment" && <ButtonLink href={`/t/${tx.ref}/pagar`} className="mt-2 w-full">{rihaEnabled() ? "PAGAR AGORA" : "EFETUAR PAGAMENTO"}</ButtonLink>}
            </div>
          </Card>
        )}

        {/* Vendedor: entrega */}
        {role === "seller" && st === "execution" && (
          <Card className="p-5">
            <h2 className="mb-3 font-bold">Submeter a entrega</h2>
            <ActionForm action={submitDeliveryAction} hidden={{ txId: tx.id }} submit="Submeter entrega" pending="A enviar…">
              <>
                <label htmlFor="note" className="text-[13px] font-semibold">O que entregou e como</label>
                <textarea id="note" name="note" rows={3} className={ta} />
                <FieldError name="note" />
                <label htmlFor="evidence" className="text-[13px] font-semibold">Prova (opcional: JPG, PNG, WEBP ou PDF até 3 MB)</label>
                <input id="evidence" name="evidence" type="file" accept="image/jpeg,image/png,image/webp,application/pdf" className="text-sm" />
                <FieldError name="evidence" />
              </>
            </ActionForm>
          </Card>
        )}

        {/* Comprador: confirmar */}
        {role === "buyer" && st === "delivery_submitted" && (
          <Card className="flex flex-col gap-3 p-5">
            <h2 className="font-bold">Recebeu o que foi combinado?</h2>
            <p className="text-sm text-muted">Confirme só depois de verificar a entrega. Se houver um problema, abra uma disputa.</p>
            <Alert kind="info"><b>Atenção:</b> ao confirmar, a Nhonga liberta o dinheiro ao vendedor. Esta ação não se desfaz.</Alert>
            <ActionForm action={confirmDeliveryAction} hidden={{ txId: tx.id }} submit="Confirmar receção" pending="A confirmar…" />
          </Card>
        )}

        {/* Cancelar */}
        {isParty && ((CAN.cancelBeforePayment as TxStatus[]).includes(st) || (role === "buyer" && st === "execution")) && (
          <details className="rounded-(--radius-card) border border-line bg-ink-900 p-5">
            <summary className="cursor-pointer text-sm font-bold">{st === "execution" ? "Cancelar e pedir reembolso" : "Cancelar transação"}</summary>
            <ActionForm action={cancelAction} hidden={{ txId: tx.id }} submit="Confirmar cancelamento" pending="A cancelar…" variant="secondary" className="mt-3">
              <>
                {st === "execution" && <p className="text-sm text-muted">O vendedor ainda não entregou. Recebe o valor pago de volta, sem comissão da Nhonga.</p>}
                <label htmlFor="c-reason" className="text-[13px] font-semibold">Motivo</label>
                <input id="c-reason" name="reason" maxLength={500} className={inputCls} />
                <FieldError name="reason" />
              </>
            </ActionForm>
          </details>
        )}

        {/* Disputa */}
        {isParty && (CAN.dispute as TxStatus[]).includes(st) && (
          <details className="rounded-(--radius-card) border border-line bg-ink-900 p-5">
            <summary className="cursor-pointer text-sm font-bold">Abrir disputa</summary>
            <ActionForm action={openDisputeAction} hidden={{ txId: tx.id }} submit="Abrir disputa" pending="A enviar…" variant="secondary" className="mt-3">
              <>
                <label htmlFor="d-reason" className="text-[13px] font-semibold">Motivo</label>
                <select id="d-reason" name="reason" defaultValue="" className={inputCls}>
                  <option value="" disabled>Escolha</option>
                  {DISPUTE_REASONS.map((r) => <option key={r} value={r}>{r}</option>)}
                </select>
                <FieldError name="reason" />
                <label htmlFor="d-details" className="text-[13px] font-semibold">O que aconteceu</label>
                <textarea id="d-details" name="details" rows={4} className={ta} />
                <FieldError name="details" />
                <label htmlFor="d-ev" className="text-[13px] font-semibold">Prova (opcional)</label>
                <input id="d-ev" name="evidence" type="file" accept="image/jpeg,image/png,image/webp,application/pdf" className="text-sm" />
                <FieldError name="evidence" />
              </>
            </ActionForm>
          </details>
        )}

        {dispute && (
          <Card className="flex flex-col gap-2 p-5">
            <h2 className="font-bold">Disputa</h2>
            <Row k="Motivo" v={dispute.reason} />
            <p className="text-sm whitespace-pre-line break-words text-snow">{dispute.details}</p>
            {dispute.status === "resolved" && <Alert kind="info">Decisão: {dispute.decision === "refund" ? "reembolso ao comprador" : "pagamento ao vendedor"}. {dispute.decisionNote}</Alert>}
          </Card>
        )}

        {payout && (
          <Card className="flex flex-col gap-2 p-5">
            <h2 className="font-bold">{payout.kind === "release" ? "Pagamento ao vendedor" : "Reembolso ao comprador"}</h2>
            <Row k="Valor" v={formatMzn(payout.amountCents)} />
            <Row k="Referência" v={payout.reference} />
            <Row k="Data" v={fmtDateTime(payout.createdAt)} />
          </Card>
        )}

        {/* ================= Administração ================= */}
        {me.isAdmin && (
          <Card className="flex flex-col gap-4 border-pending/40 p-5">
            <h2 className="font-bold text-pending">Administração</h2>
            {pendingPayment && (
              <div className="flex flex-col gap-2">
                <p className="text-sm font-bold">Comprovativo por verificar</p>
                <Row k="Método" v={PROVIDER_LABEL[pendingPayment.provider]} />
                <Row k="Referência" v={pendingPayment.providerRef} />
                <Row k="Valor indicado" v={formatMzn(pendingPayment.amountCents)} />
                <Row k="Pago em" v={pendingPayment.paidAtText} />
                {pendingPayment.receiptFileId && <a className="text-sm font-semibold" href={`/api/ficheiros/${pendingPayment.receiptFileId}`} target="_blank" rel="noopener noreferrer">Abrir comprovativo →</a>}
                {pendingPayment.reviewNote && <Alert>{pendingPayment.reviewNote}</Alert>}
                <Alert kind="info">Confirme no extrato do seu M-Pesa/e-Mola que o valor entrou com esta referência. A captura de ecrã sozinha não prova o pagamento.</Alert>
                <ActionForm action={reviewPaymentAction} hidden={{ paymentId: pendingPayment.id, decision: "confirmar" }} submit="Confirmar pagamento" pending="A confirmar…">
                  <label className="flex items-start gap-2 text-sm"><input type="checkbox" name="checked" className="mt-1 size-4 accent-brand" /> Vi o valor e a referência no extrato da conta oficial.</label>
                  <FieldError name="checked" />
                </ActionForm>
                <ActionForm action={reviewPaymentAction} hidden={{ paymentId: pendingPayment.id, decision: "rejeitar" }} submit="Rejeitar pagamento" pending="…" variant="ghost">
                  <><label htmlFor="r-note" className="text-[13px] font-semibold">Motivo da rejeição</label><input id="r-note" name="note" className={inputCls} /><FieldError name="note" /></>
                </ActionForm>
              </div>
            )}
            {dispute?.status === "open" && (
              <ActionForm action={decideDisputeAction} hidden={{ disputeId: dispute.id }} submit="Registar decisão" pending="A registar…">
                <>
                  <label htmlFor="dd" className="text-[13px] font-semibold">Decisão</label>
                  <select id="dd" name="decision" className={inputCls}><option value="liberar">Pagar ao vendedor</option><option value="reembolso">Reembolsar o comprador</option></select>
                  <label htmlFor="dn" className="text-[13px] font-semibold">Fundamentação (as duas partes vão ler)</label>
                  <textarea id="dn" name="note" rows={3} className={ta} />
                  <FieldError name="note" />
                </>
              </ActionForm>
            )}
            {(st === "release_pending" || st === "refund_pending") && invoice && (
              <ActionForm action={recordPayoutAction} hidden={{ txId: tx.id }} submit="Registar transferência feita" pending="A registar…">
                <>
                  <p className="text-sm font-bold">{st === "release_pending" ? `Transferir ${formatMzn(invoice.sellerReceivesCents)} ao vendedor` : `Reembolsar ${formatMzn(payments.find((p) => p.status === "confirmed")?.amountCents ?? invoice.totalCents)} ao comprador`}</p>
                  <p className="text-xs text-muted">Faça primeiro a transferência no telemóvel. Depois registe aqui a referência.</p>
                  <label htmlFor="po-p" className="text-[13px] font-semibold">Método</label>
                  <select id="po-p" name="provider" className={inputCls}><option value="mpesa">M-Pesa</option><option value="emola">e-Mola</option></select>
                  <label htmlFor="po-n" className="text-[13px] font-semibold">Número de destino</label>
                  <input id="po-n" name="toNumber" defaultValue={(st === "release_pending" ? seller?.contactPhone : buyer?.contactPhone) ? formatMzPhone((st === "release_pending" ? seller?.contactPhone : buyer?.contactPhone)!) : ""} className={inputCls} />
                  <FieldError name="toNumber" />
                  <label htmlFor="po-r" className="text-[13px] font-semibold">Referência da transferência</label>
                  <input id="po-r" name="reference" className={inputCls} />
                  <FieldError name="reference" />
                </>
              </ActionForm>
            )}
            {!pendingPayment && dispute?.status !== "open" && st !== "release_pending" && st !== "refund_pending" && <p className="text-sm text-muted">Nada para fazer agora nesta transação.</p>}
          </Card>
        )}
      </aside>
    </main>
  );
}

function NextStep({ st, role, myAccepted, hasOther, auto }: { st: TxStatus; role: "buyer" | "seller" | "admin"; myAccepted: boolean; hasOther: boolean; auto: boolean }) {
  const t: Partial<Record<TxStatus, string>> = {
    invitation_pending: hasOther ? "A aguardar que a outra parte aceite o convite." : "Envie o link de convite à outra parte.",
    negotiation: myAccepted ? "Aceitou o acordo. A aguardar a outra parte." : "Reveja o acordo. Aceite, rejeite ou proponha uma alteração.",
    awaiting_payment: role === "buyer"
      ? (auto ? "Carregue em \"Pagar agora\" e confirme com o PIN no seu telemóvel. A confirmação é automática." : "Efetue o pagamento e envie o comprovativo.")
      : "A aguardar o pagamento do comprador. Não entregue nada antes de aparecer \"Pagamento confirmado\" aqui na sala.",
    payment_under_review: "A equipa Nhonga está a verificar o pagamento na conta oficial.",
    execution: role === "seller" ? "Pagamento confirmado. Já pode iniciar a execução da transação." : "Pagamento confirmado. O vendedor está a preparar a entrega.",
    delivery_submitted: role === "buyer" ? "O vendedor submeteu a entrega. Verifique e confirme." : "Aguardamos a confirmação do comprador.",
    release_pending: "A equipa Nhonga vai transferir o valor ao vendedor.",
    refund_pending: "A equipa Nhonga vai reembolsar o comprador.",
    dispute_open: "A disputa está em análise. Envie mensagens e provas aqui na sala.",
    completed: "Transação concluída.", refunded: "Transação reembolsada.", cancelled: "Transação cancelada.",
  };
  if (role === "admin") return null;
  return <Alert kind={st === "dispute_open" ? "error" : "info"}><b>Próximo passo:</b> {t[st]}</Alert>;
}
