import { redirect } from "next/navigation";
import { AuthShell } from "@/components/ui";
import { RegisterForm } from "@/components/forms/AuthForms";
import { currentUser } from "@/server/session";

export const metadata = { title: "Criar conta" };

export default async function Page() {
  if (await currentUser()) redirect("/conta");
  return (
    <AuthShell title="Criar conta" subtitle="Uma só conta para comprar e vender. Escolhe o papel em cada transação.">
      <RegisterForm />
    </AuthShell>
  );
}
