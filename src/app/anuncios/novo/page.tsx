import { redirect } from "next/navigation";
import { currentUser } from "@/server/session";
import { leafCategories } from "@/server/listings";
import { ListingForm } from "@/components/forms/ListingForm";
import { SafetyBox } from "@/components/SafetyBox";
import { AdminOnly } from "@/components/AdminOnly";

export const metadata = { title: "Criar anúncio" };

export default async function Page() {
  const me = await currentUser();
  if (!me) redirect("/entrar?next=/anuncios/novo");
  if (me.isAdmin) return <AdminOnly />;
  const groups = await leafCategories();
  return (
    <main className="mx-auto flex max-w-2xl flex-col gap-8 px-5 py-12">
      <div>
        <h1 className="text-3xl font-extrabold tracking-tight">Criar anúncio</h1>
        <p className="mt-2 text-muted">Descreva com honestidade. As condições que escrever aqui servem de base ao acordo.</p>
      </div>
      <SafetyBox who="seller" />
      <ListingForm groups={groups.map((g) => ({ id: g.id, name: g.name, children: g.children.map((c) => ({ id: c.id, name: c.name })) }))} />
    </main>
  );
}
