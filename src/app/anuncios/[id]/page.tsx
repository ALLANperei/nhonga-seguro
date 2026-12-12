import { notFound } from "next/navigation";
import { currentUser } from "@/server/session";
import { getListingForViewer } from "@/server/listings";
import { Alert, Button, ButtonLink, Card, Pill } from "@/components/ui";
import { ListingStatus } from "@/components/ListingStatus";
import { Gallery } from "@/components/Gallery";
import { formatMzn } from "@/lib/money";
import { fmtDate } from "@/lib/dates";
import { Avatar } from "@/components/Avatar";
import { avatarOf } from "@/server/avatar";
import { SafetyBox } from "@/components/SafetyBox";
import { DeleteListingForm } from "@/components/forms/DeleteListingForm";
import { ListingTags } from "@/components/ListingTags";
import { Stars } from "@/components/Stars";
import { ActionForm } from "@/components/ActionForm";
import { reputationOf } from "@/server/reviews";
import { countView } from "@/server/views";
import { toggleFeaturedAction } from "@/server/admin-actions";
import { timeAgo } from "@/lib/dates";

export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ novo?: string }> }) {
  const [{ id }, sp, me] = await Promise.all([params, searchParams, currentUser()]);
  const l = await getListingForViewer(id, me?.id ?? null, !!me?.isAdmin);
  if (!l) notFound();
  const isOwner = me?.id === l.sellerId;
  if (l.status === "published" && !me?.isAdmin) await countView("listing", l.id, l.sellerId, me?.id ?? null);
  const rep = (await reputationOf([l.sellerId])).get(l.sellerId)!;
  return (
    <main className="mx-auto grid max-w-6xl gap-8 px-5 py-12 lg:grid-cols-[minmax(0,1fr)_360px]">
      <div className="flex min-w-0 flex-col gap-6">
        {sp.novo && isOwner && <Alert kind="ok">Anúncio enviado. A equipa vai revê-lo antes de ser publicado.</Alert>}
        {isOwner && l.status === "rejected" && l.reviewNote && <Alert>Motivo da rejeição: {l.reviewNote}</Alert>}
        <div className="flex flex-wrap items-center gap-2"><a href={`/marketplace?categoria=${l.categorySlug}`}><Pill tone="muted">{l.category}</Pill></a>{(isOwner || me?.isAdmin) && <ListingStatus status={l.status} />}<ListingTags featured={l.featured} sellerVerified={l.sellerIsVerified} publishedAt={l.publishedAt} views={l.views} protectedTag /></div>
        <h1 className="text-3xl font-extrabold leading-tight tracking-tight break-words sm:text-4xl">{l.title}</h1>
        <p className="-mt-3 text-sm text-muted">{l.publishedAt ? `Publicado ${timeAgo(l.publishedAt)}` : "Por publicar"} · {l.views} visualizações</p>
        <Gallery ids={l.imageIds} title={l.title} />
        <section>
          <h2 className="mb-2 text-sm font-bold uppercase tracking-wider text-muted">Descrição</h2>
          {/* Texto do utilizador: o React escapa sempre o conteúdo. Nunca usar dangerouslySetInnerHTML aqui. */}
          <p className="whitespace-pre-line leading-relaxed text-snow break-words">{l.description}</p>
        </section>
        <section>
          <h2 className="mb-2 text-sm font-bold uppercase tracking-wider text-muted">Condições de entrega</h2>
          <p className="whitespace-pre-line leading-relaxed text-snow break-words">{l.deliveryConditions}</p>
        </section>
      </div>
      <aside className="flex flex-col gap-4">
        <Card className="flex flex-col gap-4 p-6">
          <span className="text-sm text-muted">Preço</span>
          <span className="text-3xl font-extrabold">{formatMzn(l.priceCents)}</span>
          {me?.isAdmin ? <p className="text-sm text-muted">Conta de administração: só para gerir.</p> : isOwner ? <Button disabled>INICIAR NHONGA</Button> : l.status === "published" ? <ButtonLink href={`/iniciar?anuncio=${l.id}`} className="w-full">INICIAR NHONGA</ButtonLink> : null}
          <p className="text-xs text-muted">Combine e pague só dentro da Nhonga. Fora dela, não conseguimos proteger a transação.</p>
        </Card>
        {!isOwner && <SafetyBox who="buyer" pick={[1, 2, 3]} compact />}
        {isOwner && <SafetyBox who="seller" pick={[0, 2]} compact />}
        {me?.isAdmin && l.status === "published" && (
          <ActionForm action={toggleFeaturedAction} hidden={{ listingId: l.id, on: l.featured ? "0" : "1" }} submit={l.featured ? "Tirar do destaque" : "Pôr em destaque"} pending="…" variant="secondary" />
        )}
        {(isOwner || me?.isAdmin) && <DeleteListingForm listingId={l.id} admin={!isOwner} />}
        <Card className="flex flex-col gap-2 p-6">
          <span className="text-sm text-muted">Vendedor</span>
          <a href={l.sellerUsername ? `/u/${l.sellerUsername}` : undefined} className="flex items-center gap-3 text-white">
            <Avatar {...avatarOf({ id: l.sellerId, displayName: l.sellerName, avatarVersion: l.sellerAvatarVersion, email: l.sellerEmail, googleSub: l.sellerGoogleSub })} size={52} />
            <span className="min-w-0"><span className="block font-bold break-words">{l.sellerName}</span>{l.sellerUsername && <span className="block text-sm text-muted">@{l.sellerUsername}</span>}</span>
          </a>
          <Stars value={rep.avg} count={rep.count} />
          <span className="text-sm text-snow">{rep.sales} venda{rep.sales === 1 ? "" : "s"} concluída{rep.sales === 1 ? "" : "s"}</span>
          <div className="flex flex-wrap gap-2">{l.sellerIsVerified && <Pill tone="ok">Vendedor verificado</Pill>}{l.sellerPhoneVerified && <Pill tone="ok">Telefone verificado</Pill>}</div>
          <span className="text-sm text-muted">Na Nhonga desde {fmtDate(l.sellerSince)}</span>
          {l.sellerUsername && <a href={`/u/${l.sellerUsername}`} className="text-sm font-bold text-brand-bright">Ver perfil e avaliações →</a>}
        </Card>
      </aside>
    </main>
  );
}
