import { redirect } from "next/navigation";
import { AuthShell } from "@/components/ui";
import { LoginForm } from "@/components/forms/AuthForms";
import { currentUser } from "@/server/session";
import { safeNext } from "@/server/forms";

export const metadata = { title: "Entrar" };

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const next = safeNext(typeof sp.next === "string" ? sp.next : undefined);
  if (await currentUser()) redirect(next);
  return (
    <AuthShell title="Entrar" subtitle="Use o seu número e o PIN Nhonga.">
      <LoginForm next={next} notice={sp.pin === "alterado" ? "PIN alterado. Entre com o novo PIN." : undefined} />
    </AuthShell>
  );
}
