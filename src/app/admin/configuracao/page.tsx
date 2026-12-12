import { asc } from "drizzle-orm";
import { db, schema } from "@/db";
import { requireAdmin } from "@/server/session";
import { settings } from "@/server/tx";
import { updateDestinationAction, updatePaymentModeAction, updateSettingsAction } from "@/server/tx-actions";
import { env, rihaEnabled, rihaLive } from "@/lib/env";
import { CopyButton } from "@/components/CopyButton";
import { Alert } from "@/components/ui";
import { ActionForm } from "@/components/ActionForm";
import { Card, inputCls } from "@/components/ui";
import { PROVIDER_LABEL } from "@/lib/tx-rules";

export const metadata = { title: "Configuração" };

export default async function Page() {
  await requireAdmin();
  const [dests, s] = await Promise.all([db.select().from(schema.paymentDestinations).orderBy(asc(schema.paymentDestinations.id)), settings()]);
  return (
    <main className="mx-auto flex max-w-3xl flex-col gap-8 px-5 py-10">
      <h1 className="text-3xl font-extrabold tracking-tight">Configuração</h1>
      <section className="flex flex-col gap-4">
        <h2 className="text-xl font-bold">Pagamentos automáticos (RIHA)</h2>
        <Card className="flex flex-col gap-4 p-5">
          <div className="flex flex-wrap items-center gap-3">
            <span className={`rounded-full px-3 py-1 text-xs font-extrabold ${rihaEnabled() ? (rihaLive() ? "bg-ok/15 text-ok" : "bg-pending/15 text-pending") : "bg-white/5 text-muted"}`}>
              {rihaEnabled() ? (rihaLive() ? "LIGADO · PRODUÇÃO" : "LIGADO · MODO DE TESTE") : "DESLIGADO"}
            </span>
            <span className="text-sm text-snow">{rihaEnabled() ? "Os compradores pagam por M-Pesa, e-Mola ou BIM e a confirmação é automática." : "Os compradores pagam por transferência e enviam comprovativo (verificação manual)."}</span>
          </div>
          <div>
            <p className="text-[13px] font-semibold">Endereço do webhook (colar no painel do RIHA › Webhooks)</p>
            <div className="mt-1 flex items-center gap-2">
              <code className="min-w-0 flex-1 truncate rounded-lg bg-ink-800 px-3 py-2.5 text-sm">{env().APP_URL.replace(/\/$/, "")}/api/pagamentos/riha</code>
              <CopyButton text={`${env().APP_URL.replace(/\/$/, "")}/api/pagamentos/riha`} />
            </div>
          </div>
          {!rihaEnabled() && <Alert kind="info">Para ligar: crie a conta de comerciante em riha.co.mz, crie o webhook com o endereço acima e ponha no Render as variáveis <b>RIHA_SECRET_KEY</b> (sk_…) e <b>RIHA_WEBHOOK_SECRET</b> (whsec_…). Nunca as escreva no chat.</Alert>}
          <p className="text-sm text-muted">O RIHA cobra 6% por pagamento recebido; a Nhonga absorve essa taxa da comissão. O saldo do RIHA é levantado para a sua conta bancária (até 72 h). A transferência ao vendedor e os reembolsos continuam a ser feitos por si e registados no painel.</p>
          {rihaEnabled() && (
            <ActionForm action={updatePaymentModeAction} submit="Guardar" pending="…" variant="secondary">
              <label className="flex items-start gap-2 text-sm text-white">
                <input type="checkbox" name="allowManual" defaultChecked={s.allowManualPayments} className="mt-1 h-4 w-4 accent-[#C6283D]" />
                <span>Permitir também o pagamento manual por comprovativo (alternativa, verificação à mão)</span>
              </label>
            </ActionForm>
          )}
        </Card>
      </section>
      <section className="flex flex-col gap-4">
        <h2 className="text-xl font-bold">Números de pagamento</h2>
        <p className="text-sm text-muted">São os números que os compradores veem na página de pagamento. Todas as alterações ficam registadas.</p>
        {dests.map((d) => (
          <Card key={d.id} className="p-5">
            <ActionForm action={updateDestinationAction} hidden={{ id: String(d.id) }} submit={`Guardar ${PROVIDER_LABEL[d.provider]}`} pending="A guardar…" variant="secondary">
              <p className="font-bold text-brand-bright">{PROVIDER_LABEL[d.provider]}</p>
              <label className="text-[13px] font-semibold" htmlFor={`num-${d.id}`}>Número</label>
              <input id={`num-${d.id}`} name="number" defaultValue={d.number} className={inputCls} />
              <label className="text-[13px] font-semibold" htmlFor={`hold-${d.id}`}>Nome do titular (como aparece na confirmação da transferência)</label>
              <input id={`hold-${d.id}`} name="holderName" defaultValue={d.holderName} className={inputCls} />
              <label className="text-[13px] font-semibold" htmlFor={`ins-${d.id}`}>Instruções extra (opcional)</label>
              <textarea id={`ins-${d.id}`} name="instructions" rows={2} defaultValue={d.instructions} className={`${inputCls} h-auto py-3`} />
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="active" defaultChecked={d.active === 1} className="size-4 accent-brand" /> Ativo (mostrar aos compradores)</label>
            </ActionForm>
          </Card>
        ))}
      </section>
      <section className="flex flex-col gap-4">
        <h2 className="text-xl font-bold">Comissão e prazos</h2>
        <Card className="p-5">
          <ActionForm action={updateSettingsAction} submit="Guardar" pending="A guardar…" variant="secondary">
            <label className="text-[13px] font-semibold" htmlFor="pct">Comissão (%)</label>
            <input id="pct" name="commissionPct" inputMode="decimal" defaultValue={String(s.commissionBps / 100)} className={inputCls} />
            {rihaEnabled() && s.commissionBps < 600 && <Alert>Com o RIHA (6% por pagamento), uma comissão abaixo de 6% dá prejuízo.</Alert>}
            <label className="text-[13px] font-semibold" htmlFor="payer">Quem paga a comissão</label>
            <select id="payer" name="commissionPayer" defaultValue={s.commissionPayer} className={inputCls}>
              <option value="seller">O vendedor (descontada do que recebe)</option>
              <option value="buyer">O comprador (somada ao total)</option>
              <option value="split">Metade cada</option>
            </select>
            <label className="text-[13px] font-semibold" htmlFor="hours">Prazo para pagar a fatura (horas)</label>
            <input id="hours" name="paymentDeadlineHours" type="number" min={1} max={168} defaultValue={s.paymentDeadlineHours} className={inputCls} />
          </ActionForm>
        </Card>
      </section>
    </main>
  );
}
