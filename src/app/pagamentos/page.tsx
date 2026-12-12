import { LegalPage } from "@/components/Legal";
import { settings } from "@/server/tx";
import { rihaEnabled } from "@/lib/env";

export const metadata = { title: "Pagamentos, cancelamentos e reembolsos" };
export const dynamic = "force-dynamic";

export default async function Page() {
  const s = await settings();
  const auto = rihaEnabled();
  return (
    <LegalPage title="Pagamentos, cancelamentos e reembolsos">
      <section><h2>Pagamentos</h2>
        <ul>
          {auto ? (
            <>
              <li>Os pagamentos são feitos por M-Pesa, e-Mola ou BIM através do <b>RIHA</b> (riha.co.mz), uma plataforma de pagamentos moçambicana. Na sala, carregue em <b>Pagar agora</b>: abre a página segura <b>pay.riha.co.mz</b> e confirma com o PIN no seu telemóvel.</li>
              <li>A confirmação é automática: a Nhonga só considera um pagamento quando o RIHA o confirma diretamente ao nosso servidor. Capturas de ecrã ou SMS não contam.</li>
              <li>O valor fica guardado pela Nhonga até o comprador confirmar a entrega (ou até à decisão de uma disputa).</li>
              {s.allowManualPayments && <li>Em alternativa, pode transferir para os números indicados e enviar o comprovativo; nesse caso, a verificação é manual e pode demorar algumas horas.</li>}
            </>
          ) : (
            <>
              <li>Aceitamos, por agora, M-Pesa e e-Mola, por transferência para os números mostrados na página de pagamento de cada fatura.</li>
              <li>Cada pagamento é verificado manualmente pela equipa Nhonga no extrato da conta. Pode demorar algumas horas.</li>
            </>
          )}
          <li>Nunca lhe pedimos o PIN do M-Pesa, do e-Mola, do BIM ou do banco.</li>
          <li>Pagamentos com valor errado, referência repetida ou comprovativo falso são rejeitados.</li>
          <li>A fatura tem de ser paga em {s.paymentDeadlineHours} horas.</li></ul></section>
      <section><h2>Cancelamento antes do pagamento</h2><p>Qualquer das partes pode cancelar sem custos.</p></section>
      <section><h2>Cancelamento depois do pagamento e antes da entrega</h2>
        <p>O comprador pode cancelar enquanto o vendedor ainda não submeteu a entrega. Recebe de volta o valor que pagou, sem comissão da Nhonga. Por exemplo: pagou 30 000 MT, recebe 30 000 MT. Se o M-Pesa ou o e-Mola cobrarem uma taxa pela transferência de devolução, isso será indicado antes.</p></section>
      <section><h2>Depois da entrega</h2><p>Se houver um problema, abra uma disputa na sala com as provas. A decisão (reembolso ou pagamento ao vendedor) é registada por escrito e explicada às duas partes.</p></section>
      <section><h2>Pagamento ao vendedor</h2><p>Depois de o comprador confirmar a receção (ou de uma decisão de disputa), a Nhonga transfere ao vendedor o valor acordado, menos a comissão de {s.commissionBps / 100}%, para o número M-Pesa ou e-Mola indicado no perfil. O silêncio do comprador não liberta o pagamento automaticamente.</p></section>
    </LegalPage>
  );
}
