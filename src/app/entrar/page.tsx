import { redirect } from "next/navigation";
import { AuthShell, Alert } from "@/components/ui";
import { LoginForm } from "@/components/forms/AuthForms";
import { currentUser } from "@/server/session";
import { safeNext } from "@/server/forms";
import { devLoginEnabled, googleEnabled, phoneLoginEnabled } from "@/lib/env";

export const metadata = { title: "Entrar" };

const ERR: Record<string, string> = {
  google: "Não foi possível entrar com o Google. Tente outra vez.",
  sessao: "O pedido de entrada expirou. Tente outra vez.",
  suspensa: "Esta conta está suspensa. Contacte o apoio.",
};

function GoogleIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 48 48" aria-hidden="true">
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  );
}

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const next = safeNext(typeof sp.next === "string" ? sp.next : undefined);
  if (await currentUser()) redirect(next);
  const err = typeof sp.erro === "string" ? ERR[sp.erro] : undefined;
  return (
    <AuthShell title="Entrar na Nhonga" subtitle="Uma só conta para comprar e vender. Se ainda não tem conta, é criada ao entrar.">
      {err && <Alert>{err}</Alert>}
      {googleEnabled() ? (
        <a href={`/api/auth/google?next=${encodeURIComponent(next)}`}
          className="press flex min-h-[52px] items-center justify-center gap-3 rounded-(--radius-control) border border-line bg-white px-5 text-[15px] font-bold text-ink-950 hover:bg-snow">
          <GoogleIcon /> Continuar com Google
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
      <p className="text-xs leading-relaxed text-muted">Ao entrar, aceita os <a href="/termos">Termos e condições</a> e a <a href="/privacidade">Política de privacidade</a>.</p>
    </AuthShell>
  );
}
