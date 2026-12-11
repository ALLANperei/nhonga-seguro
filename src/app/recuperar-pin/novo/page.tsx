import Link from "next/link";
import { redirect } from "next/navigation";
import { phoneLoginEnabled } from "@/lib/env";
import { AuthShell, Alert } from "@/components/ui";
import { RecoverResetForm } from "@/components/forms/AuthForms";
import { readPending } from "@/server/auth-actions";
import { maskMzPhone } from "@/lib/phone";

export const metadata = { title: "Novo PIN" };

export default async function Page() {
  if (!phoneLoginEnabled()) redirect("/entrar");
  const p = await readPending("recover_pin");
  if (!p) {
    return <AuthShell title="Novo PIN"><Alert>O pedido expirou. <Link href="/recuperar-pin" className="font-semibold">Peça um novo código</Link>.</Alert></AuthShell>;
  }
  return (
    <AuthShell title="Novo PIN" subtitle={`Se ${maskMzPhone(p.phone)} tiver conta, recebeu um código por SMS.`}>
      <RecoverResetForm />
    </AuthShell>
  );
}
