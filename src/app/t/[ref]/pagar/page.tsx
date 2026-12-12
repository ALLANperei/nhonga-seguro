import { notFound, redirect } from "next/navigation";
import { and, asc, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { requireUser } from "@/server/session";
import { currentInvoice, loadTxFor } from "@/server/tx";
import { submitPaymentAction } from "@/server/tx-actions";
import { ActionForm, FieldError } from "@/components/ActionForm";
import { CopyButton } from "@/components/CopyButton";
import { Alert, Card, inputCls } from "@/components/ui";
import { formatMzn } from "@/lib/money";
import { formatMzPhone } from "@/lib/phone";
import { PROVIDER_LABEL, RIHA_FAILURE } from "@/lib/tx-rules";
import { rihaEnabled, rihaLive } from "@/lib/env";
import { settings } from "@/server/tx";
import { settleSession } from "@/server/riha";
import { startRihaCheckoutAction } from "@/server/riha-actions";
import { SafetyBox } from "@/components/SafetyBox";
import { AutoRefresh } from "@/components/AutoRefresh";
import { desc } from "drizzle-orm";

export const metadata = { title: "Efetuar pagamento" };

const e164 = (n: string) => n.startsWith("+") ? n : n.length === 9 ? `+258${n}` : `+${n}`;

export default async function Pay({ params, searchParams }: { params: Promise<{ ref: string }>; searchParams: Promise<{ sessao?: string; cancelado?: string }> }) {
  const { ref } = await params;
  const sp = await searchParams;
  const me = await requireUser(`/t/${ref}/pagar`);
  const l = await loadTxFor(ref, me);
  if (!l || l.role !== "buyer") notFound();
  const auto = rihaEnabled();

  // Regresso da página do RIHA: confirmar já com o RIHA (servidor→servidor), sem esperar pelo webhook.
  let returned: string | null = null;
  if (auto && sp.sessao && /^cs_[A-Za-z0-9_]{4,70}$/.test(sp.sessao)) {
    const [co] = await db.select({ txId: schema.gatewayCheckouts.txId }).from(schema.gatewayCheckouts).where(eq(schema.gatewayCheckouts.sessionId, sp.sessao)).limit(1);
    if (co?.txId === l.tx.id) {
      try { returned = await settleSession(sp.sessao, "retorno"); } catch { returned = "pending"; }
    }
  }
  if (l.tx.status !== "awaiting_payment" || returned === "paid" || returned === "already") redirect(`/t/${ref}${returned === "paid" || returned === "already" ? "?pago=1" : ""}`);

  const [inv, dests, cfg] = await Promise.all([
    currentInvoice(l.tx.id),
    db.select().from(schema.paymentDestinations).where(and(eq(schema.paymentDestinations.active, 1))).orderBy(asc(schema.paymentDestinations.id)),
    settings(),
  ]);
  if (!inv) notFound();
  const [last] = auto ? await db.select().from(schema.gatewayCheckouts).where(eq(schema.gatewayCheckouts.invoiceId, inv.id)).orderBy(desc(schema.gatewayCheckouts.updatedAt)).limit(1) : [];
  const failed = last?.failureCode ? (RIHA_FAILURE[last.failureCode] ?? "O pagamento não foi concluído.") : null;
  const showManual = !auto || cfg.allowManualPayments;
  const total = formatMzn(inv.totalCents);
  return (
    <main className="mx-auto flex max-w-xl flex-col gap-6 px-5 py-10">
      <div>
        <p className="text-xs font-bold tracking-wider text-muted">{l.tx.ref}</p>
        <h1 className="mt-1 text-3xl font-extrabold tracking-tight">Efetuar pagamento</h1>
      </div>
      <Card className="flex items-baseline justify-between gap-4 p-5">
        <span className="text-muted">Total a pagar</span>
        <span className="text-3xl font-extrabold">{total}</span>
      </Card>

      {returned === "pending" && (
        <Alert kind="info"><AutoRefresh seconds={4} /><b>A confirmar o seu pagamento…</b> Se já introduziu o PIN, aguarde alguns segundos. Esta página atualiza-se sozinha.</Alert>
      )}
      {failed && returned !== "pending" && <Alert><b>O último pagamento não foi concluído.</b> {failed} Nada foi cobrado. Pode tentar de novo.</Alert>}
      {sp.cancelado && !failed && <Alert kind="info">Saiu da página de pagamento sem pagar. Quando quiser, tente de novo.</Alert>}

      {auto && (
        <Card className="flex flex-col gap-4 border-brand/40 p-5">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-brand-bright">Pagamento automático protegido{!rihaLive() && " · modo de teste"}</p>
            <h2 className="mt-1 text-xl font-extrabold">Pague com M-Pesa, e-Mola ou BIM</h2>
          </div>
          <ol className="flex flex-col gap-2 text-sm text-snow">
            <li><b className="text-white">1.</b> Carregue em <b>Pagar agora</b>. Abre a página segura do RIHA (<b>pay.riha.co.mz</b>).</li>
            <li><b className="text-white">2.</b> Escolha a carteira e confirme com o PIN <b>no seu telemóvel</b>.</li>
            <li><b className="text-white">3.</b> A Nhonga confirma sozinha e avisa o vendedor. Não precisa de enviar comprovativo.</li>
          </ol>
          <div className="flex flex-wrap gap-2" aria-label="Métodos aceites">
            {["M-Pesa", "e-Mola", "BIM"].map((m) => <span key={m} className="rounded-full border border-line bg-ink-800 px-3 py-1 text-xs font-bold text-white">{m}</span>)}
          </div>
          <ActionForm action={startRihaCheckoutAction} hidden={{ txId: l.tx.id }} submit={`PAGAR AGORA ${total}`} pending="A abrir o pagamento seguro…">
            <label className="flex items-start gap-2 text-sm text-white">
              <input type="checkbox" name="rules" className="mt-1 h-4 w-4 accent-[#C6283D]" />
              <span>Li as <a href="/seguranca" className="font-bold text-brand-bright underline">regras de segurança</a> e sei que o dinheiro só é libertado ao vendedor quando eu confirmar a entrega.</span>
            </label>
            <FieldError name="rules" />
          </ActionForm>
          <p className="text-xs text-muted">Pagamentos processados pelo RIHA (riha.co.mz). A Nhonga não vê nem guarda o seu PIN.</p>
        </Card>
      )}
      <SafetyBox who="buyer" pick={[1, 2, 3]} />

      {showManual && (
      <details open={!auto} className="flex flex-col gap-6">
      {auto && <summary className="cursor-pointer text-sm font-bold text-muted">Prefere transferir e enviar o comprovativo? (confirmação manual, mais lenta)</summary>}
      <div className="mt-4 flex flex-col gap-6">
      <section className="flex flex-col gap-3">
        <h2 className="font-bold">1. Transfira para um destes números</h2>
        {dests.length === 0 && <Alert>Nenhum método de pagamento ativo. Contacte o apoio.</Alert>}
        {dests.map((d) => (
          <Card key={d.id} className="flex flex-col gap-3 p-4">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-bold uppercase tracking-wider text-brand-bright">{PROVIDER_LABEL[d.provider]}</p>
                <p className="text-xl font-extrabold">{formatMzPhone(e164(d.number))}</p>
                <p className="text-sm text-muted">Titular: {d.holderName || "a confirmar"}</p>
              </div>
              <CopyButton text={d.number.replace(/^\+258/, "")} />
            </div>
            {d.instructions && <p className="whitespace-pre-line text-sm text-snow">{d.instructions}</p>}
          </Card>
        ))}
        <Card className="flex items-center justify-between gap-3 p-4">
          <div><p className="text-xs text-muted">Escreva esta referência na mensagem da transferência</p><p className="font-bold">{l.tx.ref}</p></div>
          <CopyButton text={l.tx.ref} />
        </Card>
        <Alert kind="info">A Nhonga nunca pede o seu PIN do M-Pesa ou e-Mola. Transfira exatamente {total}.</Alert>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="font-bold">2. Envie o comprovativo</h2>
        <ActionForm action={submitPaymentAction} hidden={{ txId: l.tx.id }} submit="SUBMETER COMPROVATIVO" pending="A enviar…">
          <>
            <label htmlFor="provider" className="text-[13px] font-semibold">Método usado</label>
            <select id="provider" name="provider" defaultValue={""} className={inputCls}>
              <option value="" disabled>Escolha</option>
              {dests.map((d) => <option key={d.id} value={d.provider}>{PROVIDER_LABEL[d.provider]}</option>)}
            </select>
            <FieldError name="provider" />
            <label htmlFor="providerRef" className="text-[13px] font-semibold">Referência da transação (vem na SMS de confirmação)</label>
            <input id="providerRef" name="providerRef" autoCapitalize="characters" placeholder="Ex.: 8KJ2XXXXXX"  className={inputCls} />
            <FieldError name="providerRef" />
            <label htmlFor="amount" className="text-[13px] font-semibold">Valor transferido (MT)</label>
            <input id="amount" name="amount" inputMode="decimal"  className={inputCls} />
            <FieldError name="amount" />
            <label htmlFor="paidAt" className="text-[13px] font-semibold">Data e hora aproximada</label>
            <input id="paidAt" name="paidAt" placeholder="Ex.: hoje às 14h30"  className={inputCls} />
            <FieldError name="paidAt" />
            <label htmlFor="receipt" className="text-[13px] font-semibold">Captura de ecrã ou recibo (JPG, PNG, WEBP ou PDF até 3 MB)</label>
            <input id="receipt" name="receipt" type="file" accept="image/jpeg,image/png,image/webp,application/pdf" className="text-sm" />
            <FieldError name="receipt" />
            <Alert kind="info">Enviar o comprovativo não confirma o pagamento. A equipa Nhonga verifica na conta oficial e avisa as duas partes.</Alert>
          </>
        </ActionForm>
      </section>
      </div>
      </details>
      )}
    </main>
  );
}
