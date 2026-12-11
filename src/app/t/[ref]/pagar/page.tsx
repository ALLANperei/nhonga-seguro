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
import { PROVIDER_LABEL } from "@/lib/tx-rules";

export const metadata = { title: "Efetuar pagamento" };

const e164 = (n: string) => n.startsWith("+") ? n : n.length === 9 ? `+258${n}` : `+${n}`;

export default async function Pay({ params }: { params: Promise<{ ref: string }> }) {
  const { ref } = await params;
  const me = await requireUser(`/t/${ref}/pagar`);
  const l = await loadTxFor(ref, me);
  if (!l || l.role !== "buyer") notFound();
  if (l.tx.status !== "awaiting_payment") redirect(`/t/${ref}`);
  const [inv, dests] = await Promise.all([
    currentInvoice(l.tx.id),
    db.select().from(schema.paymentDestinations).where(and(eq(schema.paymentDestinations.active, 1))).orderBy(asc(schema.paymentDestinations.id)),
  ]);
  if (!inv) notFound();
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
    </main>
  );
}
