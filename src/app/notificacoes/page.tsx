import Link from "next/link";
import { desc, eq, inArray } from "drizzle-orm";
import { db, schema } from "@/db";
import { requireUser } from "@/server/session";
import { markNotificationsReadAction } from "@/server/tx-actions";
import { Button, Card } from "@/components/ui";
import { STATUS_LABEL, type TxStatus } from "@/lib/tx-rules";
import { timeAgo } from "@/lib/dates";

export const metadata = { title: "Notificações" };

/** Cada notificação mostra o nome da Nhonga a que diz respeito (título, referência e estado). */
export default async function Page() {
  const me = await requireUser("/notificacoes");
  const rows = await db.select().from(schema.notifications).where(eq(schema.notifications.userId, me.id))
    .orderBy(desc(schema.notifications.id)).limit(100);
  const txIds = [...new Set(rows.map((r) => r.txId).filter((x): x is string => !!x))];
  const txs = txIds.length ? await db.select({ id: schema.transactions.id, ref: schema.transactions.ref, title: schema.transactions.title, status: schema.transactions.status })
    .from(schema.transactions).where(inArray(schema.transactions.id, txIds)) : [];
  const txOf = (id: string | null) => txs.find((r) => r.id === id);
  return (
    <main className="mx-auto flex max-w-3xl flex-col gap-6 px-5 py-10">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="text-3xl font-extrabold tracking-tight">Notificações</h1>
        <form action={markNotificationsReadAction}><Button variant="secondary" type="submit">Marcar todas como lidas</Button></form>
      </div>
      {rows.length === 0 ? <Card className="p-8 text-center text-muted">Sem notificações.</Card> : (
        <ul className="flex flex-col gap-2">
          {rows.map((n) => {
            const tx = txOf(n.txId);
            const inner = (
              <>
                <span className="mb-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                  {tx ? <><b className="max-w-full truncate text-[13px] text-white">{tx.title}</b><span className="text-muted">{tx.ref}</span><span className="rounded-full border border-line px-2 py-0.5 font-bold text-muted">{STATUS_LABEL[tx.status as TxStatus]}</span></>
                    : <b className="text-[13px] text-white">Nhonga Seguro</b>}
                  {!n.readAt && <span className="ml-auto size-2 rounded-full bg-brand-bright" aria-label="Por ler" />}
                </span>
                <span className={`block break-words ${n.readAt ? "text-muted" : "text-snow"}`}>{n.text}</span>
                <span className="mt-1 block text-xs text-muted">{timeAgo(n.createdAt)}</span>
              </>
            );
            return <li key={n.id} className={`rounded-xl border p-3.5 ${n.readAt ? "border-line" : "border-brand/40 bg-burgundy/30"}`}>{tx ? <Link href={`/t/${tx.ref}`} className="block text-white">{inner}</Link> : inner}</li>;
          })}
        </ul>
      )}
    </main>
  );
}
