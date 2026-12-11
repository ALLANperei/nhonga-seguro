import Link from "next/link";
import { redirect } from "next/navigation";
import { phoneLoginEnabled } from "@/lib/env";
import { AuthShell, Alert } from "@/components/ui";
import { VerifyForm } from "@/components/forms/AuthForms";
import { readPending } from "@/server/auth-actions";
import { maskMzPhone } from "@/lib/phone";

export const metadata = { title: "Confirmar número" };

export default async function Page() {
  if (!phoneLoginEnabled()) redirect("/entrar");
  const p = await readPending("register");
  if (!p) {
    return (
      <AuthShell title="Confirmar número">
        <Alert>A verificação expirou. <Link href="/registar" className="font-semibold">Comece o registo outra vez</Link>.</Alert>
      </AuthShell>
    );
  }
  return (
    <AuthShell title="Confirmar número" subtitle={`Enviámos um código por SMS para ${maskMzPhone(p.phone)}. É válido durante 5 minutos.`}>
      <VerifyForm />
    </AuthShell>
  );
}
