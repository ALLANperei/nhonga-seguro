import { LegalPage } from "@/components/Legal";
import { settings } from "@/server/tx";

export const metadata = { title: "Pagamentos, cancelamentos e reembolsos" };
export const dynamic = "force-dynamic";

export default async function Page() {
  const s = await settings();
  return (
    <LegalPage title="Pagamentos, cancelamentos e reembolsos">
      <section><h2>Pagamentos</h2>
        <ul><li>Aceitamos, por agora, M-Pesa e e-Mola, por transferência para os números mostrados na página de pagamento de cada fatura.</li>
          <li>Nunca lhe pedimos o PIN do M-Pesa, do e-Mola ou do banco.</li>
          <li>Cada pagamento é verificado manualmente pela equipa Nhonga no extrato da conta. Pode demorar algumas horas.</li>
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
