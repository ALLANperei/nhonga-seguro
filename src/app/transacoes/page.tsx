import Link from "next/link";
import { desc, eq, or } from "drizzle-orm";
import { db, schema } from "@/db";
import { requireUser } from "@/server/session";
import { ButtonLink, Card, Pill } from "@/components/ui";
import { STATUS_LABEL, STATUS_TONE, type TxStatus } from "@/lib/tx-rules";
import { fmtDate } from "@/lib/dates";

export const metadata = { title: "As minhas transações" };

export default async function Page() {
  const me = await requireUser("/transacoes");
  const rows = await db.select().from(schema.transactions)
    .where(or(eq(schema.transactions.buyerId, me.id), eq(schema.transactions.sellerId, me.id)))
    .orderBy(desc(schema.transactions.updatedAt)).limit(100);
  return (
    <main className="mx-auto flex max-w-4xl flex-col gap-6 px-5 py-10">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="text-3xl font-extrabold tracking-tight">As minhas transações</h1>
        <ButtonLink href="/iniciar">INICIAR NHONGA</ButtonLink>
      </div>
      {rows.length === 0 ? <Card className="p-8 text-center text-muted">Ainda não tem transações.</Card> : (
        <ul className="flex flex-col gap-3">
          {rows.map((t) => (
            <li key={t.id}>
              <Link href={`/t/${t.ref}`} className="press flex flex-wrap items-center gap-3 rounded-(--radius-card) border border-line bg-ink-900 p-4 text-white hover:border-line-strong">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-bold">{t.title}</p>
                  <p className="text-xs text-muted">{t.ref} · {t.buyerId === me.id ? "Comprador" : "Vendedor"} · {fmtDate(t.updatedAt)}</p>
                </div>
                <Pill tone={STATUS_TONE[t.status as TxStatus]}>{STATUS_LABEL[t.status as TxStatus]}</Pill>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
