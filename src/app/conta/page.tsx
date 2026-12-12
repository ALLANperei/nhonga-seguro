import { and, desc, eq, gt, isNull } from "drizzle-orm";
import { cookies } from "next/headers";
import { db, schema } from "@/db";
import { requireUser } from "@/server/session";
import { logoutAction, logoutAllAction } from "@/server/auth-actions";
import { Alert, Button, ButtonLink, Card, Pill } from "@/components/ui";
import { LogoutOthersForm } from "@/components/forms/AuthForms";
import { ThemeToggle } from "@/components/ThemeToggle";
import { InstallPrompt } from "@/components/InstallPrompt";
import { formatMzPhone } from "@/lib/phone";
import { fmtDate, fmtDateTime } from "@/lib/dates";

export const metadata = { title: "Conta e segurança" };

function device(ua: string | null) {
  if (!ua) return "Dispositivo desconhecido";
  const os = /Android/i.test(ua) ? "Android" : /iPhone|iPad/i.test(ua) ? "iPhone" : /Windows/i.test(ua) ? "Windows" : /Mac OS/i.test(ua) ? "Mac" : /Linux/i.test(ua) ? "Linux" : "Outro";
  const br = /Edg\//.test(ua) ? "Edge" : /OPR\//.test(ua) ? "Opera" : /Chrome\//.test(ua) ? "Chrome" : /Firefox\//.test(ua) ? "Firefox" : /Safari\//.test(ua) ? "Safari" : "Navegador";
  return `${br} · ${os}`;
}

export default async function Conta() {
  const me = await requireUser("/conta");
  const theme = (await cookies()).get("tema")?.value === "light" ? "light" : "dark";
  const sessions = await db.select({ id: schema.sessions.id, userAgent: schema.sessions.userAgent, lastSeenAt: schema.sessions.lastSeenAt, ip: schema.sessions.ip })
    .from(schema.sessions)
    .where(and(eq(schema.sessions.userId, me.id), isNull(schema.sessions.revokedAt), gt(schema.sessions.expiresAt, new Date())))
    .orderBy(desc(schema.sessions.lastSeenAt)).limit(20);
  return (
    <main className="mx-auto flex max-w-3xl flex-col gap-6 px-5 py-10">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-brand-bright">Conta</p>
          <h1 className="text-3xl font-extrabold tracking-tight">Conta e segurança</h1>
          <p className="mt-1 text-sm text-muted">Como entra, os seus dispositivos e as preferências. {me.isAdmin ? "" : <>Para mudar a foto, o nome ou a bio, vá a <a href="/perfil" className="font-bold text-brand-bright">O meu perfil</a>.</>}</p>
        </div>
        <form action={logoutAction}><Button variant="secondary" type="submit" className="px-6">Sair</Button></form>
      </div>

      <Card className="flex flex-col gap-3 p-6">
        <h2 className="text-lg font-bold">Como entra</h2>
        <div className="flex flex-wrap gap-2">
          {me.googleSub && <Pill tone="ok">Conta Google: {me.email}</Pill>}
          {me.phone ? <Pill tone="ok">Telefone {formatMzPhone(me.phone)}</Pill> : null}
          {me.isAdmin && <Pill tone="pending">Administração</Pill>}
          {me.verified && <Pill tone="ok">Vendedor verificado</Pill>}
        </div>
        <p className="text-sm text-snow">Membro desde {fmtDate(me.createdAt)}. Para proteger a conta, ative a verificação em dois passos na sua conta Google.</p>
        <a href="/recuperar" className="text-sm font-bold text-brand-bright">Perdeu o acesso à conta Google? Recuperar a conta →</a>
      </Card>

      <Card className="flex flex-col gap-4 p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-bold">Sessões ativas ({sessions.length})</h2>
        </div>
        <ul className="flex flex-col divide-y divide-line">
          {sessions.map((s) => (
            <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm">
              <span className="min-w-0 flex-1 truncate text-snow">{device(s.userAgent)}{s.id === me.sessionId && <span className="ml-2 font-bold text-ok">· este dispositivo</span>}</span>
              <span className="text-muted">{fmtDateTime(s.lastSeenAt)}</span>
            </li>
          ))}
        </ul>
        <div className="grid gap-3 sm:grid-cols-2">
          <LogoutOthersForm />
          <form action={logoutAllAction}><Button type="submit" className="w-full">Terminar sessão em todos os dispositivos</Button></form>
        </div>
        <p className="text-xs text-muted">&ldquo;Todos os dispositivos&rdquo; inclui este: sai logo e terá de entrar de novo. Os outros dispositivos saem em segundos.</p>
      </Card>

      <Card className="flex flex-col gap-3 p-6">
        <h2 className="text-lg font-bold">Preferências</h2>
        <div className="flex items-center justify-between gap-3"><span className="text-snow">Tema claro / escuro</span><ThemeToggle initial={theme} className="border border-line" /></div>
        <div className="flex flex-wrap items-center justify-between gap-3"><span className="text-snow">Atalho no ecrã inicial do telemóvel</span><span className="flex gap-2"><InstallPrompt /><ButtonLink href="/instalar" variant="ghost" className="px-3">Como fazer</ButtonLink></span></div>
      </Card>
      {me.isAdmin && <Alert kind="info">Esta é a conta de administração: serve só para gerir a Nhonga. Para comprar ou vender, use uma conta pessoal.</Alert>}
    </main>
  );
}
