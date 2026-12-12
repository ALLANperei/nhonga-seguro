import { eq, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { requireUser } from "@/server/session";
import { respondInviteAction } from "@/server/tx-actions";
import { latestAgreement } from "@/server/tx";
import { ActionForm } from "@/components/ActionForm";
import { SafetyBox } from "@/components/SafetyBox";
import { Alert, AuthShell, Card } from "@/components/ui";
import { sha256 } from "@/lib/crypto";
import { formatMzn } from "@/lib/money";

export const metadata = { title: "Convite" };

export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  await requireUser(`/convite/${token}`);
  const ok = /^[A-Za-z0-9_-]{20,64}$/.test(token);
  const [tx] = ok ? await db.select().from(schema.transactions).where(eq(schema.transactions.inviteTokenHash, sha256(token))).limit(1) : [];
  if (!tx || tx.status !== "invitation_pending") return <AuthShell title="Convite"><Alert>Este convite já não é válido ou já foi usado.</Alert></AuthShell>;
  const [creator] = await db.select({ name: schema.users.displayName }).from(schema.users).where(sql`${schema.users.id} = ${tx.createdBy}`);
  const a = await latestAgreement(tx.id);
  const youAre = tx.buyerId ? "vendedor" : "comprador";
  return (
    <AuthShell title="Convite para uma Nhonga" subtitle={`${creator?.name ?? "Alguém"} convidou-o para negociar como ${youAre}.`}>
      <Card className="flex flex-col gap-2 p-5">
        <p className="font-bold break-words">{tx.title}</p>
        <p className="text-sm whitespace-pre-line break-words text-muted">{tx.description}</p>
        {a && <p className="text-lg font-extrabold">{formatMzn(a.amountCents)}</p>}
      </Card>
      <p className="text-sm text-muted">Ao aceitar, entra na sala privada. O acordo ainda pode ser negociado antes de qualquer pagamento.</p>
      <SafetyBox who="all" pick={[0, 1, 4]} compact />
      <ActionForm action={respondInviteAction} hidden={{ token, decision: "aceitar" }} submit="Aceitar convite" pending="A aceitar…" />
      <ActionForm action={respondInviteAction} hidden={{ token, decision: "recusar" }} submit="Recusar" pending="…" variant="ghost" />
    </AuthShell>
  );
}
