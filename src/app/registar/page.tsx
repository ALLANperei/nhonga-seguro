import { redirect } from "next/navigation";
import { AuthShell, Alert } from "@/components/ui";
import { RegisterForm } from "@/components/forms/AuthForms";
import { currentUser } from "@/server/session";
import { safeNext } from "@/server/forms";
import { devLoginEnabled, googleEnabled, phoneLoginEnabled } from "@/lib/env";
import { GoogleIcon } from "@/components/GoogleIcon";

export const metadata = { title: "Criar conta" };

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const next = safeNext(typeof sp.next === "string" ? sp.next : undefined);
  if (await currentUser()) redirect("/perfil");
  return (
    <AuthShell title="Criar conta" subtitle="Uma só conta para comprar e vender. É grátis e leva menos de um minuto.">
      <ol className="flex flex-col gap-2 text-sm text-snow">
        <li><b className="text-white">1.</b> Escolha a sua conta Google (não precisa de criar senha nova).</li>
        <li><b className="text-white">2.</b> Escolha o seu nome de utilizador e o número para receber pagamentos.</li>
        <li><b className="text-white">3.</b> Pronto: já pode vender, comprar e publicar pedidos.</li>
      </ol>
      {googleEnabled() ? (
        <a href={`/api/auth/google?next=${encodeURIComponent(next)}`}
          className="press flex min-h-[52px] items-center justify-center gap-3 rounded-(--radius-control) border border-brand bg-brand px-5 text-[15px] font-bold text-on-brand hover:bg-brand-bright">
          <GoogleIcon /> Criar conta com Google
        </a>
      ) : !devLoginEnabled() && <Alert kind="info">A criação de conta com Google ainda não está configurada.</Alert>}
      {devLoginEnabled() && <Alert kind="info">Modo de teste: crie a conta em <a href="/entrar" className="font-bold">Iniciar sessão</a> com um e-mail de teste.</Alert>}
      {phoneLoginEnabled() && <RegisterForm />}
      <p className="border-t border-line pt-4 text-sm text-snow">Já tem conta? <a href="/entrar" className="font-bold text-brand-bright">Iniciar sessão</a></p>
      <p className="text-xs leading-relaxed text-muted">Ao criar conta, aceita os <a href="/termos">Termos e condições</a>, a <a href="/privacidade">Política de privacidade</a> e as <a href="/seguranca">Regras de segurança</a>.</p>
    </AuthShell>
  );
}
