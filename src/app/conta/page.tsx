import Link from "next/link";
import { and, desc, eq, gt, isNull } from "drizzle-orm";
import { db, schema } from "@/db";
import { requireUser } from "@/server/session";
import { listMyListings } from "@/server/listings";
import { updateProfileAction } from "@/server/auth-actions";
import { ActionForm, FieldError } from "@/components/ActionForm";
import { Alert, ButtonLink, Card, Pill, inputCls } from "@/components/ui";
import { LogoutOthersForm } from "@/components/forms/AuthForms";
import { ListingStatus } from "@/components/ListingStatus";
import { DeleteListingForm } from "@/components/forms/DeleteListingForm";
import { Avatar } from "@/components/Avatar";
import { AvatarPicker } from "@/components/AvatarPicker";
import { avatarOf } from "@/server/avatar";
import { uploadAvatarAction, removeAvatarAction } from "@/server/avatar-actions";
import { formatMzPhone } from "@/lib/phone";
import { formatMzn } from "@/lib/money";
import { fmtDate, fmtDateTime } from "@/lib/dates";

export const metadata = { title: "A minha conta" };

export default async function Page({ searchParams }: { searchParams: Promise<{ bemvindo?: string; apagado?: string; foto?: string }> }) {
  const me = await requireUser("/conta");
  const sp = await searchParams;
  const [mine, sessions] = await Promise.all([
    listMyListings(me.id),
    db.select({ id: schema.sessions.id, userAgent: schema.sessions.userAgent, lastSeenAt: schema.sessions.lastSeenAt })
      .from(schema.sessions)
      .where(and(eq(schema.sessions.userId, me.id), isNull(schema.sessions.revokedAt), gt(schema.sessions.expiresAt, new Date())))
      .orderBy(desc(schema.sessions.lastSeenAt)).limit(20),
  ]);
  return (
    <main className="mx-auto flex max-w-4xl flex-col gap-8 px-5 py-12">
      {sp.bemvindo && <Alert kind="ok">Conta criada. Bem-vindo à Nhonga! Complete o perfil abaixo para poder negociar.</Alert>}
      {sp.apagado && <Alert kind="ok">Anúncio apagado.</Alert>}
      {sp.foto === "removida" && <Alert kind="ok">Foto removida.</Alert>}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex min-w-0 items-center gap-4">
          <Avatar {...avatarOf(me)} size={72} />
          <div className="min-w-0">
          <h1 className="text-3xl font-extrabold tracking-tight break-words">{me.displayName}</h1>
          <p className="mt-1 text-muted break-words">{me.username ? `@${me.username} · ` : ""}{me.email ?? (me.phone ? formatMzPhone(me.phone) : "")} · desde {fmtDate(me.createdAt)}</p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <ButtonLink href="/iniciar">INICIAR NHONGA</ButtonLink>
          <ButtonLink href="/anuncios/novo" variant="secondary">Criar anúncio</ButtonLink>
        </div>
      </div>

      <Card className="p-6">
        <h2 className="text-lg font-bold">Foto de perfil</h2>
        {me.isAdmin ? (
          <div className="mt-4 flex items-center gap-4">
            <Avatar {...avatarOf(me)} size={80} />
            <p className="max-w-md text-sm text-snow">Como administrador, o seu perfil aparece sempre com o símbolo da Nhonga Seguro, nos anúncios, nas salas e nas mensagens da equipa.</p>
          </div>
        ) : (
          <>
            <p className="mt-1 text-sm text-muted">Aparece nos seus anúncios e nas salas de negociação, para os outros saberem com quem falam. Use uma foto sua, de cara visível.</p>
            <div className="mt-4 flex flex-wrap items-end gap-6">
              <ActionForm action={uploadAvatarAction} submit="Guardar foto" pending="A guardar…" variant="secondary" className="max-w-sm" resetOnSuccess>
                <AvatarPicker />
              </ActionForm>
              {me.avatarVersion > 0 && (
                <ActionForm action={removeAvatarAction} submit="Remover foto" pending="…" variant="ghost" className="max-w-[180px]" />
              )}
            </div>
          </>
        )}
      </Card>

      <Card className="p-6">
        <h2 className="text-lg font-bold">Perfil</h2>
        <ActionForm action={updateProfileAction} submit="Guardar perfil" pending="A guardar…" variant="secondary" className="mt-4 max-w-lg">
          <>
            <label htmlFor="displayName" className="text-[13px] font-semibold">Nome</label>
            <input id="displayName" name="displayName" defaultValue={me.displayName} className={inputCls} />
            <FieldError name="displayName" />
            <label htmlFor="username" className="text-[13px] font-semibold">Nome de utilizador (é assim que os outros o convidam)</label>
            <input id="username" name="username" defaultValue={me.username ?? ""} className={inputCls} />
            <FieldError name="username" />
            <label htmlFor="contactPhone" className="text-[13px] font-semibold">Número M-Pesa ou e-Mola para receber pagamentos e reembolsos</label>
            <input id="contactPhone" name="contactPhone" type="tel" placeholder="84 123 4567" defaultValue={(me.contactPhone ? formatMzPhone(me.contactPhone) : "")} className={inputCls} />
            <FieldError name="contactPhone" />
          </>
        </ActionForm>
      </Card>

      <Card className="p-6">
        <h2 className="text-lg font-bold">Verificação</h2>
        <div className="mt-3 flex flex-wrap gap-2">
          {me.googleSub && <Pill tone="ok">E-mail verificado (Google)</Pill>}
          {me.phone ? <Pill tone="ok">Telefone verificado</Pill> : <Pill tone="muted">Telefone por verificar</Pill>}
          <Pill tone="muted">Identidade por verificar</Pill>
        </div>
      </Card>

      <Card className="p-6">
        <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="text-lg font-bold">Os meus anúncios</h2><Link href="/transacoes" className="text-sm font-semibold">Ver transações →</Link></div>
        {mine.length === 0 ? (
          <p className="mt-3 text-muted">Ainda não tem anúncios. <Link href="/anuncios/novo" className="font-semibold">Criar o primeiro</Link>.</p>
        ) : (
          <ul className="mt-4 divide-y divide-line">
            {mine.map((l) => (
              <li key={l.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <Link href={`/anuncios/${l.id}`} className="min-w-0 flex-1 truncate font-semibold text-white">{l.title}</Link>
                <span className="text-sm text-snow">{formatMzn(l.priceCents)}</span>
                <ListingStatus status={l.status} />
                <div className="w-full"><DeleteListingForm listingId={l.id} compact /></div>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card className="p-6">
        <h2 className="text-lg font-bold">Sessões ativas</h2>
        <ul className="mt-4 flex flex-col gap-3">
          {sessions.map((s) => (
            <li key={s.id} className="flex flex-wrap justify-between gap-2 text-sm">
              <span className="min-w-0 flex-1 truncate text-snow">{s.userAgent || "Dispositivo desconhecido"}{s.id === me.sessionId && <span className="ml-2 text-ok">· este dispositivo</span>}</span>
              <span className="text-muted">{fmtDateTime(s.lastSeenAt)}</span>
            </li>
          ))}
        </ul>
        <div className="mt-5 max-w-sm"><LogoutOthersForm /></div>
      </Card>
    </main>
  );
}
