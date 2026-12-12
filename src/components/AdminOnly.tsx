import { ADMIN_ONLY } from "@/lib/roles";
import { ButtonLink, Card } from "./ui";

export function AdminOnly() {
  return (
    <main className="mx-auto flex max-w-xl flex-col gap-4 px-5 py-16">
      <Card className="flex flex-col gap-3 p-6">
        <h1 className="text-2xl font-extrabold">Só para administrar</h1>
        <p className="text-snow">{ADMIN_ONLY}</p>
        <ButtonLink href="/admin" className="self-start">Ir para a administração</ButtonLink>
      </Card>
    </main>
  );
}
