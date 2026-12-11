import Link from "next/link";
import { ButtonLink, Card } from "@/components/ui";
import { leafCategories } from "@/server/listings";

export const dynamic = "force-dynamic";

const steps = [
  ["Inicie a Nhonga", "Como comprador ou vendedor, convide a outra parte pelo nome de utilizador, telefone ou link seguro."],
  ["Feche o acordo", "Preço, prazos e condições ficam escritos. Cada alteração cria uma nova versão que as duas partes aceitam."],
  ["Pague e aguarde a verificação", "Paga por M-Pesa, e-Mola ou M-Cash e envia o comprovativo. Só a equipa Nhonga confirma o pagamento."],
  ["Receba e confirme", "O vendedor entrega com provas. Depois da sua confirmação, o valor é libertado ao vendedor."],
];

export default async function Home() {
  const groups = await leafCategories();
  return (
    <main>
      <section className="bg-[radial-gradient(60%_60%_at_85%_0%,var(--color-burgundy)_0%,var(--color-ink-950)_70%)]">
        <div className="mx-auto max-w-6xl px-5 pb-24 pt-16 sm:pt-24">
          <p className="mb-4 text-[13px] font-bold uppercase tracking-[0.14em] text-brand-bright">Transações digitais seguras em Moçambique</p>
          <h1 className="max-w-3xl text-[clamp(40px,7vw,68px)] font-extrabold leading-[1.02] tracking-[-0.035em]">
            Negocie com confiança.<br /><span className="text-brand-bright">Transacione com segurança.</span>
          </h1>
          <p className="mt-6 max-w-xl text-lg leading-relaxed text-snow">
            A Nhonga junta compradores e vendedores que não se conhecem numa sala privada: acordo escrito, pagamento verificado, entrega com provas e apoio em caso de disputa.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <ButtonLink href="/registar" className="px-6 py-4 text-base">Criar conta</ButtonLink>
            <ButtonLink href="/marketplace" variant="secondary" className="px-6 py-4 text-base">Explorar marketplace</ButtonLink>
          </div>
        </div>
      </section>

      <section id="como-funciona" className="border-t border-ink-800 py-20">
        <div className="mx-auto max-w-6xl px-5">
          <p className="mb-3 text-[13px] font-bold uppercase tracking-[0.14em] text-brand-bright">Como funciona</p>
          <h2 className="text-4xl font-extrabold tracking-tight">Quatro passos, tudo registado.</h2>
          <ol className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {steps.map(([t, d], i) => (
              <li key={t}>
                <Card className="h-full p-6">
                  <span className="text-[13px] font-extrabold text-muted">0{i + 1}</span>
                  <h3 className="mt-3 text-lg font-bold">{t}</h3>
                  <p className="mt-2 text-[15px] leading-relaxed text-muted">{d}</p>
                </Card>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="pb-24">
        <div className="mx-auto max-w-6xl px-5">
          <h2 className="text-4xl font-extrabold tracking-tight">Ativos e serviços digitais.</h2>
          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {groups.map((g) => (
              <Link key={g.id} href={`/marketplace?categoria=${g.slug}`}
                className="press flex min-h-44 flex-col justify-end gap-2 rounded-(--radius-card) border border-line bg-[linear-gradient(170deg,var(--color-burgundy)_0%,var(--color-ink-900)_70%)] p-6 text-white hover:border-line-strong">
                <span className="text-xl font-bold">{g.name}</span>
                <span className="text-sm leading-snug text-muted">{g.children.slice(0, 3).map((c) => c.name).join(", ")}…</span>
              </Link>
            ))}
          </div>
          <p className="mt-5 text-[13px] text-muted">Cada anúncio é revisto. A transferência de contas depende das regras de cada plataforma.</p>
        </div>
      </section>
    </main>
  );
}
