import { redirect } from "next/navigation";
import { AuthShell, Alert } from "@/components/ui";
import { LoginForm } from "@/components/forms/AuthForms";
import { currentUser } from "@/server/session";
import { safeNext } from "@/server/forms";
import { GoogleIcon } from "@/components/GoogleIcon";
import { devLoginEnabled, googleEnabled, phoneLoginEnabled } from "@/lib/env";

export const metadata = { title: "Iniciar sessão" };

const ERR: Record<string, string> = {
  google: "Não foi possível entrar com o Google. Tente outra vez.",
  sessao: "O pedido de entrada expirou. Tente outra vez.",
  suspensa: "Esta conta está suspensa. Contacte o apoio.",
};


export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const next = safeNext(typeof sp.next === "string" ? sp.next : undefined);
  if (await currentUser()) redirect(next);
  const err = typeof sp.erro === "string" ? ERR[sp.erro] : undefined;
  return (
    <AuthShell title="Iniciar sessão" subtitle="Bem-vindo de volta. Entre com a conta Google que usou para criar a conta na Nhonga.">
      {sp.terminada && <Alert kind="info">A sessão foi terminada. Entre de novo para continuar.</Alert>}
      {err && <Alert>{err}</Alert>}
      {googleEnabled() ? (
        <a href={`/api/auth/google?next=${encodeURIComponent(next)}`}
          className="press flex min-h-[52px] items-center justify-center gap-3 rounded-(--radius-control) border border-line bg-white px-5 text-[15px] font-bold text-ink-950 hover:bg-snow">
          <GoogleIcon /> Iniciar sessão com Google
        </a>
      ) : !devLoginEnabled() && <Alert kind="info">A entrada com Google ainda não está configurada.</Alert>}
      {devLoginEnabled() && (
        <form action="/api/auth/dev" method="post" className="flex flex-col gap-3 rounded-(--radius-card) border border-dashed border-pending/40 p-4">
          <p className="text-sm font-bold text-pending">Modo de teste local (sem Google)</p>
          <input name="email" type="email" required placeholder="email@teste.com" aria-label="E-mail de teste"
            className="h-12 rounded-(--radius-control) border border-line bg-ink-900 px-3.5 text-white" />
          <button className="press min-h-11 rounded-(--radius-control) border border-line bg-ink-800 font-bold">Entrar como teste</button>
        </form>
      )}
      {phoneLoginEnabled() && (
        <>
          <div className="flex items-center gap-3 text-xs text-muted"><span className="h-px flex-1 bg-line" />ou com telefone<span className="h-px flex-1 bg-line" /></div>
          <LoginForm next={next} notice={sp.pin === "alterado" ? "PIN alterado. Entre com o novo PIN." : undefined} />
        </>
      )}
      <div className="flex flex-col gap-2 border-t border-line pt-4 text-sm">
        <p className="text-snow">Ainda não tem conta? <a href={`/registar${next !== "/" ? `?next=${encodeURIComponent(next)}` : ""}`} className="font-bold text-brand-bright">Criar conta</a></p>
        <p className="text-snow">Perdeu o acesso à sua conta? <a href="/recuperar" className="font-bold text-brand-bright">Recuperar conta</a></p>
      </div>
      <p className="text-xs leading-relaxed text-muted">Ao entrar, aceita os <a href="/termos">Termos e condições</a> e a <a href="/privacidade">Política de privacidade</a>.</p>
    </AuthShell>
  );
}
