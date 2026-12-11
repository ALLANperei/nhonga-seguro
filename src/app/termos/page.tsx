import { LegalPage } from "@/components/Legal";
import { settings } from "@/server/tx";
import { env } from "@/lib/env";

export const metadata = { title: "Termos e condições" };
export const dynamic = "force-dynamic";

export default async function Page() {
  const s = await settings();
  const contact = env().SUPPORT_EMAIL || "o contacto indicado no perfil da Nhonga Seguro";
  return (
    <LegalPage title="Termos e condições">
      <section><h2>1. O que é a Nhonga Seguro</h2>
        <p>A Nhonga Seguro é uma plataforma que ajuda compradores e vendedores de ativos e serviços digitais em Moçambique a negociar, registar um acordo, pagar e acompanhar a entrega. A Nhonga não é um banco, não é uma instituição de moeda eletrónica e não está licenciada pelo Banco de Moçambique. Não vende nem compra os produtos anunciados.</p></section>
      <section><h2>2. Conta</h2>
        <ul><li>Para usar a plataforma precisa de uma conta (por exemplo, com o Google). É responsável pelo que acontece na sua conta.</li>
          <li>Tem de ter pelo menos 18 anos e dar informação verdadeira.</li>
          <li>Podemos suspender contas usadas para fraude, abuso ou atividades ilegais.</li></ul></section>
      <section><h2>3. Como funciona uma transação</h2>
        <ul><li>As duas partes aceitam o mesmo acordo (valor, prazo e condições) dentro da sala privada.</li>
          <li>O comprador transfere o valor da fatura para o número indicado na página de pagamento e envia o comprovativo.</li>
          <li>A equipa Nhonga verifica o pagamento manualmente. Uma captura de ecrã, sozinha, não confirma nada.</li>
          <li>Depois da confirmação, o vendedor entrega. O comprador confirma a receção e a Nhonga transfere ao vendedor o valor acordado, menos a comissão.</li>
          <li>Só contam como registo oficial as mensagens, propostas, provas e acordos feitos dentro da plataforma.</li></ul></section>
      <section><h2>4. Comissão</h2>
        <p>A comissão atual é de {s.commissionBps / 100}% do valor acordado, {s.commissionPayer === "seller" ? "paga pelo vendedor" : s.commissionPayer === "buyer" ? "paga pelo comprador" : "dividida entre as partes"}. É mostrada antes de aceitar o acordo e só é cobrada em transações concluídas.</p></section>
      <section><h2>5. Cancelamentos, reembolsos e disputas</h2>
        <p>Veja a <a href="/pagamentos">Política de pagamentos, cancelamentos e reembolsos</a>. Em caso de disputa, a equipa Nhonga analisa as provas registadas na sala e regista a decisão por escrito.</p></section>
      <section><h2>6. O que não é permitido</h2>
        <ul><li>Vender contas, dados ou bens que não lhe pertencem ou cuja transferência é proibida pelas regras da plataforma de origem.</li>
          <li>Fraude, comprovativos falsos, lavagem de dinheiro ou qualquer atividade ilegal.</li>
          <li>Combinar pagamentos fora da Nhonga depois de iniciar uma transação aqui (nesse caso não conseguimos protegê-lo).</li></ul></section>
      <section><h2>7. Limites de responsabilidade</h2>
        <p>Fazemos verificações razoáveis, mas não garantimos a qualidade, a legalidade ou a transferibilidade dos produtos anunciados. A transferência de contas de redes sociais pode violar as regras dessas plataformas; a decisão de comprar ou vender é das partes.</p></section>
      <section><h2>8. Contacto</h2><p>Dúvidas e reclamações: {contact}.</p></section>
    </LegalPage>
  );
}
