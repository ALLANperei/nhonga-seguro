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

export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ novo?: string }> }) {
  const [{ id }, sp, me] = await Promise.all([params, searchParams, currentUser()]);
  const l = await getListingForViewer(id, me?.id ?? null, !!me?.isAdmin);
  if (!l) notFound();
  const isOwner = me?.id === l.sellerId;
  return (
    <main className="mx-auto grid max-w-6xl gap-8 px-5 py-12 lg:grid-cols-[minmax(0,1fr)_360px]">
      <div className="flex min-w-0 flex-col gap-6">
        {sp.novo && isOwner && <Alert kind="ok">Anúncio enviado. A equipa vai revê-lo antes de ser publicado.</Alert>}
        {isOwner && l.status === "rejected" && l.reviewNote && <Alert>Motivo da rejeição: {l.reviewNote}</Alert>}
        <div className="flex flex-wrap items-center gap-2"><Pill tone="muted">{l.category}</Pill>{isOwner && <ListingStatus status={l.status} />}</div>
        <h1 className="text-3xl font-extrabold leading-tight tracking-tight break-words sm:text-4xl">{l.title}</h1>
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
          {isOwner ? <Button disabled>INICIAR NHONGA</Button> : l.status === "published" ? <ButtonLink href={`/iniciar?anuncio=${l.id}`}>INICIAR NHONGA</ButtonLink> : null}
          <p className="text-xs text-muted">Combine e pague só dentro da Nhonga. Fora dela, não conseguimos proteger a transação.</p>
        </Card>
        {!isOwner && <SafetyBox who="buyer" pick={[1, 2, 3]} compact />}
        {isOwner && <SafetyBox who="seller" pick={[0, 2]} compact />}
        {(isOwner || me?.isAdmin) && <DeleteListingForm listingId={l.id} admin={!isOwner} />}
        <Card className="flex flex-col gap-2 p-6">
          <div className="flex items-center gap-3">
            <Avatar {...avatarOf({ id: l.sellerId, displayName: l.sellerName, avatarVersion: l.sellerAvatarVersion, email: l.sellerEmail, googleSub: l.sellerGoogleSub })} size={52} />
            <span className="min-w-0 font-bold break-words">{l.sellerName}</span>
          </div>
          {l.sellerUsername && <span className="text-sm text-muted">@{l.sellerUsername}</span>}
          <div className="flex flex-wrap gap-2">{l.sellerPhoneVerified && <Pill tone="ok">Telefone verificado</Pill>}</div>
          <span className="text-sm text-muted">Na Nhonga desde {fmtDate(l.sellerSince)}</span>
        </Card>
      </aside>
    </main>
  );
}
