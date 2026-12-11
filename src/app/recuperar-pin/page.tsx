import { redirect } from "next/navigation";
import { phoneLoginEnabled } from "@/lib/env";
import { AuthShell } from "@/components/ui";
import { RecoverRequestForm } from "@/components/forms/AuthForms";

export const metadata = { title: "Recuperar PIN" };

export default function Page() {
  if (!phoneLoginEnabled()) redirect("/entrar");
  return (
    <AuthShell title="Recuperar PIN" subtitle="Se o número tiver conta, enviamos um código por SMS.">
      <RecoverRequestForm />
    </AuthShell>
  );
}
