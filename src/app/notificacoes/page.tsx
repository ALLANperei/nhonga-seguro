import Link from "next/link";
import { desc, eq, inArray } from "drizzle-orm";
import { db, schema } from "@/db";
import { requireUser } from "@/server/session";
import { markNotificationsReadAction } from "@/server/tx-actions";
import { Button, Card } from "@/components/ui";
import { fmtDateTime } from "@/lib/dates";

export const metadata = { title: "Notificações" };

export default async function Page() {
  const me = await requireUser("/notificacoes");
  const rows = await db.select().from(schema.notifications).where(eq(schema.notifications.userId, me.id))
    .orderBy(desc(schema.notifications.id)).limit(100);
  const txIds = [...new Set(rows.map((r) => r.txId).filter((x): x is string => !!x))];
  const refs = txIds.length ? await db.select({ id: schema.transactions.id, ref: schema.transactions.ref }).from(schema.transactions).where(inArray(schema.transactions.id, txIds)) : [];
  const refOf = (id: string | null) => refs.find((r) => r.id === id)?.ref;
  return (
    <main className="mx-auto flex max-w-3xl flex-col gap-6 px-5 py-10">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="text-3xl font-extrabold tracking-tight">Notificações</h1>
        <form action={markNotificationsReadAction}><Button variant="secondary" type="submit">Marcar todas como lidas</Button></form>
      </div>
      {rows.length === 0 ? <Card className="p-8 text-center text-muted">Sem notificações.</Card> : (
        <ul className="flex flex-col gap-2">
          {rows.map((n) => {
            const ref = refOf(n.txId);
            const inner = (<><span className={`break-words ${n.readAt ? "text-muted" : "font-semibold text-white"}`}>{n.text}</span><span className="block text-xs text-muted">{fmtDateTime(n.createdAt)}</span></>);
            return <li key={n.id} className={`rounded-xl border p-3.5 ${n.readAt ? "border-ink-800" : "border-brand/40 bg-burgundy/30"}`}>{ref ? <Link href={`/t/${ref}`} className="block text-white">{inner}</Link> : inner}</li>;
          })}
        </ul>
      )}
    </main>
  );
}
