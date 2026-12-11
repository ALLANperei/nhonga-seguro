import Link from "next/link";
import { redirect } from "next/navigation";
import { and, desc, eq, gt, isNull } from "drizzle-orm";
import { db, schema } from "@/db";
import { currentUser } from "@/server/session";
import { listMyListings } from "@/server/listings";
import { Alert, ButtonLink, Card, Pill } from "@/components/ui";
import { LogoutOthersForm } from "@/components/forms/AuthForms";
import { ListingStatus } from "@/components/ListingStatus";
import { formatMzPhone } from "@/lib/phone";
import { formatMzn } from "@/lib/money";
import { fmtDate, fmtDateTime } from "@/lib/dates";

export const metadata = { title: "A minha conta" };

export default async function Page({ searchParams }: { searchParams: Promise<{ bemvindo?: string }> }) {
  const me = await currentUser();
  if (!me) redirect("/entrar?next=/conta");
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
      {sp.bemvindo && <Alert kind="ok">Conta criada e número confirmado. Bem-vindo à Nhonga.</Alert>}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight break-words">{me.displayName}</h1>
          <p className="mt-1 text-muted">{formatMzPhone(me.phone)} · membro desde {fmtDate(me.createdAt)}</p>
        </div>
        <ButtonLink href="/anuncios/novo">Criar anúncio</ButtonLink>
      </div>

      <Card className="p-6">
        <h2 className="text-lg font-bold">Verificação</h2>
        <div className="mt-3 flex flex-wrap gap-2">
          <Pill tone="ok">Telefone verificado</Pill>
          <Pill tone="muted">Identidade por verificar</Pill>
        </div>
        <p className="mt-3 text-sm text-muted">Confirmar o telefone não é verificação de identidade.</p>
      </Card>

      <Card className="p-6">
        <h2 className="text-lg font-bold">Os meus anúncios</h2>
        {mine.length === 0 ? (
          <p className="mt-3 text-muted">Ainda não tem anúncios. <Link href="/anuncios/novo" className="font-semibold">Criar o primeiro</Link>.</p>
        ) : (
          <ul className="mt-4 divide-y divide-line">
            {mine.map((l) => (
              <li key={l.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <Link href={`/anuncios/${l.id}`} className="min-w-0 flex-1 truncate font-semibold text-white">{l.title}</Link>
                <span className="text-sm text-snow">{formatMzn(l.priceCents)}</span>
                <ListingStatus status={l.status} />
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
