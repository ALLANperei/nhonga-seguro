import { redirect } from "next/navigation";
import { AuthShell } from "@/components/ui";
import { RegisterForm } from "@/components/forms/AuthForms";
import { currentUser } from "@/server/session";
import { phoneLoginEnabled } from "@/lib/env";

export const metadata = { title: "Criar conta" };

export default async function Page() {
  if (await currentUser()) redirect("/conta");
  if (!phoneLoginEnabled()) redirect("/entrar");
  return (
    <AuthShell title="Criar conta" subtitle="Uma só conta para comprar e vender. Escolhe o papel em cada transação.">
      <RegisterForm />
    </AuthShell>
  );
}
