import { ButtonLink } from "@/components/ui";
export default function NotFound() {
  return (
    <main className="mx-auto flex max-w-md flex-col items-start gap-4 px-5 py-24">
      <h1 className="text-3xl font-extrabold">Página não encontrada</h1>
      <p className="text-muted">O endereço não existe ou não tem acesso a ele.</p>
      <ButtonLink href="/marketplace" variant="secondary">Ir para o marketplace</ButtonLink>
    </main>
  );
}
