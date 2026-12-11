import { InstallPrompt } from "@/components/InstallPrompt";
import { Card } from "@/components/ui";
import { LogoMark } from "@/components/Logo";

export const metadata = { title: "Instalar a app" };

export default function Page() {
  return (
    <main className="mx-auto flex max-w-xl flex-col gap-6 px-5 py-12">
      <LogoMark size={64} />
      <h1 className="text-3xl font-extrabold tracking-tight">Instale a Nhonga no seu telemóvel</h1>
      <p className="text-muted">Fica com um ícone no ecrã principal e abre como uma app. Não ocupa quase espaço nenhum.</p>
      <InstallPrompt big />
      <Card className="flex flex-col gap-2 p-5">
        <h2 className="font-bold">Android (Chrome)</h2>
        <ol className="list-decimal pl-5 text-sm leading-relaxed text-snow">
          <li>Toque nos três pontos ⋮ no canto superior direito.</li>
          <li>Escolha <b>Instalar app</b> ou <b>Adicionar ao ecrã principal</b>.</li>
          <li>Confirme. O ícone da Nhonga aparece no ecrã.</li>
        </ol>
      </Card>
      <Card className="flex flex-col gap-2 p-5">
        <h2 className="font-bold">iPhone (Safari)</h2>
        <ol className="list-decimal pl-5 text-sm leading-relaxed text-snow">
          <li>Toque no botão Partilhar (quadrado com seta para cima).</li>
          <li>Escolha <b>Adicionar ao ecrã principal</b>.</li>
          <li>Toque em <b>Adicionar</b>.</li>
        </ol>
      </Card>
    </main>
  );
}
