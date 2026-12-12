import Link from "next/link";
import { RULES_ALL, RULES_BUYER, RULES_SELLER, SCAM_SIGNS } from "@/lib/safety";
import { rihaEnabled } from "@/lib/env";
import { supportEmail } from "@/lib/support";

export const metadata = { title: "Regras de segurança", description: "Como comprar e vender no digital com segurança na Nhonga Seguro." };
export const dynamic = "force-dynamic";

function Rules({ title, items, id }: { title: string; items: { t: string; d: string }[]; id?: string }) {
  return (
    <section id={id} className="flex scroll-mt-24 flex-col gap-3">
      <h2 className="text-xl font-extrabold">{title}</h2>
      <ol className="flex flex-col gap-2.5">
        {items.map((r, i) => (
          <li key={r.t} className="flex gap-3 rounded-xl border border-line bg-ink-900 p-4">
            <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-brand text-sm font-extrabold text-on-brand">{i + 1}</span>
            <div><p className="font-bold text-white">{r.t}</p><p className="mt-0.5 text-sm leading-relaxed text-snow">{r.d}</p></div>
          </li>
        ))}
      </ol>
    </section>
  );
}

export default function Seguranca() {
  const auto = rihaEnabled();
  return (
    <main className="mx-auto flex max-w-3xl flex-col gap-10 px-5 py-12">
      <div>
        <p className="text-xs font-bold uppercase tracking-wider text-brand-bright">Segurança</p>
        <h1 className="mt-1 text-4xl font-extrabold tracking-tight">Regras de segurança</h1>
        <p className="mt-3 max-w-2xl text-snow">A Nhonga só consegue proteger o que acontece dentro da plataforma. Siga estas regras em todas as negociações — elas valem para si e para a outra parte.</p>
      </div>

      <section className="grid gap-3 sm:grid-cols-3">
        {[
          ["Dinheiro guardado", "O pagamento fica com a Nhonga até o comprador confirmar a entrega."],
          [auto ? "Confirmação automática" : "Verificação na conta oficial", auto ? "Pagamentos M-Pesa, e-Mola e BIM pelo RIHA são confirmados sozinhos, sem comprovativos." : "Cada pagamento é verificado pela equipa no extrato oficial."],
          ["Tudo registado", "Acordos, mensagens e provas ficam na sala e não podem ser apagados."],
        ].map(([t, d]) => (
          <div key={t} className="rounded-xl border border-brand/35 bg-burgundy/40 p-4"><p className="font-extrabold text-white">{t}</p><p className="mt-1 text-sm text-snow">{d}</p></div>
        ))}
      </section>

      <Rules title="Para todos" items={RULES_ALL} />
      <Rules id="comprador" title="Se vai comprar" items={RULES_BUYER} />
      <Rules id="vendedor" title="Se vai vender" items={RULES_SELLER} />

      <section className="flex flex-col gap-3 rounded-xl border border-danger/30 bg-danger/5 p-5">
        <h2 className="text-xl font-extrabold">Sinais de burla</h2>
        <ul className="flex flex-col gap-1.5 pl-5 text-snow [&_li]:list-disc">{SCAM_SIGNS.map((x) => <li key={x}>{x}</li>)}</ul>
        <p className="text-sm text-snow">Viu algum destes sinais? <b className="text-white">Pare</b>, não pague nem entregue, e abra uma disputa na sala{supportEmail() ? <> ou escreva para <a className="font-bold text-brand-bright" href={`mailto:${supportEmail()}`}>{supportEmail()}</a></> : null}.</p>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="text-xl font-extrabold">Proteja a sua conta</h2>
        <ul className="flex flex-col gap-1.5 pl-5 text-snow [&_li]:list-disc">
          <li>Ative a verificação em dois passos na conta Google que usa para entrar na Nhonga.</li>
          <li>Não entre na Nhonga em telemóveis ou computadores de outras pessoas; se entrar, carregue em <b>Sair</b> no fim.</li>
          <li>Ao comprar uma conta de rede social, mude logo a senha, o e-mail e o número de recuperação, e ative a verificação em dois passos.</li>
        </ul>
      </section>

      <p className="text-sm text-muted">Veja também: <Link href="/pagamentos" className="font-bold">Pagamentos e reembolsos</Link> · <Link href="/termos" className="font-bold">Termos</Link></p>
    </main>
  );
}
