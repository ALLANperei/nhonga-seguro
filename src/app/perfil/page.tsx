import Link from "next/link";
import { desc, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { requireUser } from "@/server/session";
import { listMyListings } from "@/server/listings";
import { updateProfileAction } from "@/server/auth-actions";
import { ActionForm, FieldError } from "@/components/ActionForm";
import { Alert, ButtonLink, Card, inputCls } from "@/components/ui";
import { ListingStatus } from "@/components/ListingStatus";
import { DeleteListingForm } from "@/components/forms/DeleteListingForm";
import { Avatar } from "@/components/Avatar";
import { AvatarPicker } from "@/components/AvatarPicker";
import { Stars } from "@/components/Stars";
import { avatarOf } from "@/server/avatar";
import { uploadAvatarAction, removeAvatarAction } from "@/server/avatar-actions";
import { closeRequestAction } from "@/server/request-actions";
import { reputationOf } from "@/server/reviews";
import { formatMzPhone } from "@/lib/phone";
import { formatMzn } from "@/lib/money";
import { fmtDate } from "@/lib/dates";
import { redirect } from "next/navigation";

export const metadata = { title: "O meu perfil" };

export default async function Perfil({ searchParams }: { searchParams: Promise<{ bemvindo?: string; apagado?: string; foto?: string }> }) {
  const me = await requireUser("/perfil");
  if (me.isAdmin) redirect("/conta");
  const sp = await searchParams;
  const [mine, requests, rep] = await Promise.all([
    listMyListings(me.id),
    db.select().from(schema.purchaseRequests).where(eq(schema.purchaseRequests.buyerId, me.id)).orderBy(desc(schema.purchaseRequests.createdAt)).limit(30),
    reputationOf([me.id]).then((m) => m.get(me.id)!),
  ]);
  const ta = `${inputCls} h-auto py-3 leading-relaxed`;
  return (
    <main className="mx-auto flex max-w-4xl flex-col gap-8 px-5 py-10">
      {sp.bemvindo && <Alert kind="ok">Conta criada. Bem-vindo à Nhonga! Complete o perfil abaixo (nome de utilizador e número para receber) para poder negociar.</Alert>}
      {sp.apagado && <Alert kind="ok">Anúncio apagado.</Alert>}
      {sp.foto === "removida" && <Alert kind="ok">Foto removida.</Alert>}

      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex min-w-0 items-center gap-4">
          <Avatar {...avatarOf(me)} size={76} />
          <div className="min-w-0">
            <p className="text-xs font-bold uppercase tracking-wider text-brand-bright">O meu perfil</p>
            <h1 className="text-3xl font-extrabold tracking-tight break-words">{me.displayName}</h1>
            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted">
              {me.username && <span>@{me.username}</span>}<span>membro desde {fmtDate(me.createdAt)}</span>
              <Stars value={rep.avg} count={rep.count} /><span>{rep.sales} vendas · {rep.purchases} compras</span>
            </div>
          </div>
        </div>
        {me.username && <ButtonLink href={`/u/${me.username}`} variant="secondary">Ver como os outros me veem</ButtonLink>}
      </div>

      <Card className="p-6">
        <h2 className="text-lg font-bold">Foto de perfil</h2>
        <p className="mt-1 text-sm text-muted">Aparece nos seus anúncios, pedidos e salas. Use uma foto sua, de cara visível.</p>
        <div className="mt-4 flex flex-wrap items-end gap-6">
          <ActionForm action={uploadAvatarAction} submit="Guardar foto" pending="A guardar…" variant="secondary" className="max-w-sm" resetOnSuccess>
            <AvatarPicker />
          </ActionForm>
          {me.avatarVersion > 0 && <ActionForm action={removeAvatarAction} submit="Remover foto" pending="…" variant="ghost" className="max-w-[180px]" />}
        </div>
      </Card>

      <Card className="p-6">
        <h2 className="text-lg font-bold">Dados do perfil</h2>
        <ActionForm action={updateProfileAction} submit="Guardar perfil" pending="A guardar…" variant="secondary" className="mt-4 max-w-lg">
          <>
            <label htmlFor="displayName" className="text-[13px] font-semibold">Nome</label>
            <input id="displayName" name="displayName" defaultValue={me.displayName} className={inputCls} />
            <FieldError name="displayName" />
            <label htmlFor="username" className="text-[13px] font-semibold">Nome de utilizador (é assim que os outros o encontram e convidam)</label>
            <input id="username" name="username" defaultValue={me.username ?? ""} className={inputCls} />
            <FieldError name="username" />
            <label htmlFor="bio" className="text-[13px] font-semibold">Sobre mim (opcional)</label>
            <textarea id="bio" name="bio" rows={3} maxLength={300} defaultValue={me.bio ?? ""} placeholder="Ex.: Vendo páginas de Instagram e faço gestão de redes sociais." className={ta} />
            <FieldError name="bio" />
            <label htmlFor="contactPhone" className="text-[13px] font-semibold">Número M-Pesa ou e-Mola para receber pagamentos e reembolsos (não é público)</label>
            <input id="contactPhone" name="contactPhone" type="tel" placeholder="84 123 4567" defaultValue={me.contactPhone ? formatMzPhone(me.contactPhone) : ""} className={inputCls} />
            <FieldError name="contactPhone" />
          </>
        </ActionForm>
      </Card>

      <Card id="anuncios" className="scroll-mt-24 p-6">
        <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="text-lg font-bold">Os meus anúncios ({mine.length})</h2><ButtonLink href="/anuncios/novo" className="px-4">VENDER</ButtonLink></div>
        {mine.length === 0 ? <p className="mt-3 text-muted">Ainda não tem anúncios.</p> : (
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

      <Card id="pedidos" className="scroll-mt-24 p-6">
        <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="text-lg font-bold">Os meus pedidos de compra ({requests.filter((r) => r.status !== "removed").length})</h2><ButtonLink href="/pedidos/novo" variant="secondary" className="px-4">Publicar pedido</ButtonLink></div>
        {requests.length === 0 ? <p className="mt-3 text-muted">Procura algo que não está à venda? Publique um pedido e os vendedores contactam-no.</p> : (
          <ul className="mt-4 divide-y divide-line">
            {requests.filter((r) => r.status !== "removed").map((r) => (
              <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <Link href={`/pedidos/${r.id}`} className="min-w-0 flex-1 truncate font-semibold text-white">{r.title}</Link>
                <span className="text-xs font-bold text-muted">{r.status === "open" ? "Aberto" : "Fechado"} · {r.views} visualizações</span>
                {r.status === "open" && <ActionForm action={closeRequestAction} hidden={{ id: r.id }} submit="Fechar" pending="…" variant="ghost" />}
              </li>
            ))}
          </ul>
        )}
      </Card>
    </main>
  );
}
