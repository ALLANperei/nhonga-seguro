import { desc, eq, gt, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { requireAdmin } from "@/server/session";
import { ActionForm } from "@/components/ActionForm";
import { Card, inputCls } from "@/components/ui";
import { fmtDateTime } from "@/lib/dates";
import { banAction, closeRecoveryAction, unbanAction } from "@/server/admin-actions";
import { STRIKE_LIMIT } from "@/server/ipban";
import { clientIp } from "@/server/request";

export const metadata = { title: "Segurança · Admin" };
export const dynamic = "force-dynamic";

export default async function AdminSeguranca() {
  await requireAdmin();
  const [bans, top, recovery, myIp] = await Promise.all([
    db.select().from(schema.ipBans).where(gt(schema.ipBans.until, new Date())).orderBy(desc(schema.ipBans.updatedAt)).limit(100),
    db.execute<{ ip: string; points: number; last: Date; reason: string }>(sql`
      select ip, sum((details->>'points')::int)::int as points, max(created_at) as last,
             (array_agg(details->>'reason' order by created_at desc))[1] as reason
      from security_events where type = 'strike' and created_at > now() - interval '24 hours' and ip is not null
      group by ip order by points desc limit 30`),
    db.select().from(schema.recoveryRequests).where(eq(schema.recoveryRequests.status, "open")).orderBy(desc(schema.recoveryRequests.createdAt)).limit(50),
    clientIp(),
  ]);
  return (
    <main className="mx-auto flex max-w-5xl flex-col gap-8 px-5 py-12">
      <div>
        <h1 className="text-3xl font-extrabold tracking-tight">Segurança</h1>
        <p className="mt-2 text-sm text-muted">Cada sinal de ataque soma pontos ao IP. Com {STRIKE_LIMIT} pontos em 10 minutos o IP é bloqueado: 1 h na primeira vez, 24 h na segunda, 7 dias a partir da terceira. O seu IP agora: <code className="text-snow">{myIp}</code> (a sua conta de administrador nunca é bloqueada).</p>
      </div>

      <section className="flex flex-col gap-3">
        <h2 className="text-xl font-bold">IPs bloqueados agora ({bans.length})</h2>
        {bans.length === 0 ? <Card className="p-6 text-muted">Nenhum IP bloqueado.</Card> : (
          <ul className="flex flex-col gap-2">
            {bans.map((b) => (
              <li key={b.ip} className="flex flex-wrap items-center gap-3 rounded-xl border border-line bg-ink-900 p-3.5">
                <code className="font-bold text-white">{b.ip}</code>
                <span className="min-w-0 flex-1 text-sm text-snow">{b.reason}</span>
                <span className="text-xs text-muted">até {fmtDateTime(b.until)} · nível {b.level}</span>
                <ActionForm action={unbanAction} hidden={{ ip: b.ip }} submit="Desbloquear" pending="…" variant="secondary" />
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-xl font-bold">Bloquear um IP à mão</h2>
        <Card className="p-5">
          <ActionForm action={banAction} submit="Bloquear" pending="A bloquear…" className="grid gap-3 sm:grid-cols-[1fr_160px_1fr_auto] sm:items-end">
            <input name="ip" placeholder="41.220.10.5" aria-label="IP" className={inputCls} />
            <select name="hours" aria-label="Duração" defaultValue="24" className={inputCls}>
              <option value="1">1 hora</option><option value="24">24 horas</option><option value="168">7 dias</option><option value="720">30 dias</option>
            </select>
            <input name="reason" placeholder="Motivo" aria-label="Motivo" maxLength={200} className={inputCls} />
          </ActionForm>
        </Card>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-xl font-bold">Atividade suspeita nas últimas 24 h</h2>
        {top.rows.length === 0 ? <Card className="p-6 text-muted">Nada registado.</Card> : (
          <ul className="flex flex-col gap-2">
            {top.rows.map((r) => (
              <li key={r.ip} className="flex flex-wrap items-center gap-3 rounded-xl border border-line bg-ink-900 p-3.5 text-sm">
                <code className="font-bold text-white">{r.ip}</code>
                <span className="rounded-full bg-danger/10 px-2.5 py-0.5 text-xs font-bold text-danger">{r.points} pontos</span>
                <span className="min-w-0 flex-1 text-snow">{r.reason}</span>
                <span className="text-xs text-muted">{fmtDateTime(new Date(r.last))}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section id="recuperacao" className="flex flex-col gap-3">
        <h2 className="text-xl font-bold">Pedidos de recuperação de conta ({recovery.length})</h2>
        {recovery.length === 0 ? <Card className="p-6 text-muted">Nenhum pedido em aberto.</Card> : (
          <ul className="flex flex-col gap-2">
            {recovery.map((r) => (
              <li key={r.id} className="flex flex-col gap-2 rounded-xl border border-line bg-ink-900 p-4 text-sm">
                <div className="flex flex-wrap gap-x-4 gap-y-1"><b className="text-white">{r.email}</b>{r.username && <span className="text-snow">@{r.username}</span>}<span className="text-snow">Contacto: {r.contact}</span><span className="text-xs text-muted">{fmtDateTime(r.createdAt)} · IP {r.ip}</span></div>
                <p className="whitespace-pre-wrap text-snow">{r.details}</p>
                <p className="text-xs text-muted">Confirme a identidade pelo contacto indicado antes de alterar o e-mail da conta. Nunca peça senhas.</p>
                <ActionForm action={closeRecoveryAction} hidden={{ id: r.id }} submit="Marcar como tratado" pending="…" variant="secondary" className="max-w-[220px]" />
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}
