import { LegalPage } from "@/components/Legal";
import { env } from "@/lib/env";

export const metadata = { title: "Política de privacidade" };
export const dynamic = "force-dynamic";

export default function Page() {
  const contact = env().SUPPORT_EMAIL || "o contacto de apoio da Nhonga Seguro";
  return (
    <LegalPage title="Política de privacidade">
      <section><h2>Que dados recolhemos</h2>
        <ul><li>Da sua conta Google: nome, e-mail e um identificador. Não temos acesso à sua senha Google.</li>
          <li>O que nos dá: nome de utilizador, número M-Pesa/e-Mola para receber, anúncios, mensagens, propostas, comprovativos e provas de entrega.</li>
          <li>Dados técnicos de segurança: endereço IP, navegador e registos de acesso.</li></ul></section>
      <section><h2>Para quê</h2>
        <ul><li>Fazer funcionar as transações, verificar pagamentos e resolver disputas.</li>
          <li>Prevenir fraude e proteger as contas.</li>
          <li>Cumprir obrigações legais.</li></ul></section>
      <section><h2>Quem vê</h2><p>As mensagens e anexos de uma sala só são visíveis às duas partes e à equipa Nhonga. O seu número de recebimento só é usado pela equipa para lhe transferir valores. Não vendemos dados.</p></section>
      <section><h2>Durante quanto tempo</h2><p>Guardamos os registos de transações e pagamentos pelo tempo necessário para resolver disputas e cumprir obrigações legais e contabilísticas.</p></section>
      <section><h2>Os seus direitos</h2><p>Pode pedir acesso, correção ou eliminação dos seus dados, exceto os que tenhamos de guardar por lei ou para disputas em curso. Contacto: {contact}.</p></section>
    </LegalPage>
  );
}
