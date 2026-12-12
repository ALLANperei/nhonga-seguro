import Link from "next/link";
import { Avatar } from "./Avatar";
import { ListingTags } from "./ListingTags";
import { Stars } from "./Stars";
import { avatarOf } from "@/server/avatar";
import { formatMzn } from "@/lib/money";
import { timeAgo } from "@/lib/dates";
import type { Reputation } from "@/server/reviews";

export type ListingRowData = {
  id: string; title: string; priceCents: number; publishedAt: Date | null; category: string; seller: string; sellerId: string;
  sellerAvatarVersion: number; sellerEmail: string | null; sellerGoogleSub: string | null; sellerIsVerified: boolean;
  coverId: string | null; views: number; featured: boolean; updatedAt: Date;
};

const eye = <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" /></svg>;

/** Lista estilo fórum (como no Swapd): título, etiquetas, categoria, vendedor, visualizações e última atividade. */
export function ListingList({ rows, reps, grid }: { rows: ListingRowData[]; reps: Map<string, Reputation>; grid?: boolean }) {
  if (grid) {
    return (
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {rows.map((l) => (
          <li key={l.id}>
            <Link href={`/anuncios/${l.id}`} className="press flex h-full flex-col overflow-hidden rounded-(--radius-card) border border-line bg-ink-900 text-white hover:border-line-strong">
              <div className="relative flex aspect-[4/3] items-end bg-[linear-gradient(160deg,var(--color-burgundy),var(--color-ink-900))] p-3">
                {l.coverId && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={`/api/imagens/${l.coverId}`} alt="" loading="lazy" className="absolute inset-0 size-full object-cover" />
                )}
                <span className="on-dark relative rounded-full bg-black/60 px-2.5 py-1 text-xs font-bold text-snow">{l.category}</span>
              </div>
              <div className="flex flex-1 flex-col gap-2 p-4">
                <ListingTags featured={l.featured} sellerVerified={l.sellerIsVerified} publishedAt={l.publishedAt} views={l.views} />
                <span className="line-clamp-2 font-bold leading-snug break-words">{l.title}</span>
                <Seller l={l} rep={reps.get(l.sellerId)} />
                <span className="mt-auto flex items-end justify-between gap-2 pt-1">
                  <span className="text-xl font-extrabold">{formatMzn(l.priceCents)}</span>
                  <span className="flex items-center gap-1 text-xs text-muted">{eye}{l.views}</span>
                </span>
              </div>
            </Link>
          </li>
        ))}
      </ul>
    );
  }
  return (
    <div className="overflow-hidden rounded-(--radius-card) border border-line bg-ink-900">
      <div className="hidden grid-cols-[1fr_120px_90px_110px] gap-4 border-b border-line px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-muted md:grid">
        <span>Anúncio</span><span className="text-right">Preço</span><span className="text-right">Vistas</span><span className="text-right">Atividade</span>
      </div>
      <ul className="divide-y divide-line">
        {rows.map((l) => (
          <li key={l.id}>
            <Link href={`/anuncios/${l.id}`} className="grid gap-3 px-4 py-3.5 text-white hover:bg-ink-800 md:grid-cols-[1fr_120px_90px_110px] md:items-center md:gap-4">
              <span className="flex min-w-0 gap-3">
                <span className="relative size-14 shrink-0 overflow-hidden rounded-lg bg-[linear-gradient(160deg,var(--color-burgundy),var(--color-ink-800))]">
                  {l.coverId && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={`/api/imagens/${l.coverId}`} alt="" loading="lazy" className="size-full object-cover" />
                  )}
                </span>
                <span className="flex min-w-0 flex-col gap-1">
                  <span className="line-clamp-2 font-bold leading-snug break-words">{l.title}</span>
                  <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted"><span className="font-semibold text-snow">{l.category}</span><ListingTags featured={l.featured} sellerVerified={l.sellerIsVerified} publishedAt={l.publishedAt} views={l.views} /></span>
                  <Seller l={l} rep={reps.get(l.sellerId)} />
                </span>
              </span>
              <span className="flex items-center justify-between gap-3 md:contents">
                <span className="text-lg font-extrabold md:text-right md:text-base">{formatMzn(l.priceCents)}</span>
                <span className="flex items-center gap-1 text-xs text-muted md:justify-end md:text-sm">{eye}{l.views}</span>
                <span className="text-xs text-muted md:text-right md:text-sm">{timeAgo(l.updatedAt > (l.publishedAt ?? l.updatedAt) ? l.updatedAt : (l.publishedAt ?? l.updatedAt))}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Seller({ l, rep }: { l: ListingRowData; rep?: Reputation }) {
  return (
    <span className="flex min-w-0 items-center gap-2 text-xs text-muted">
      <Avatar {...avatarOf({ id: l.sellerId, displayName: l.seller, avatarVersion: l.sellerAvatarVersion, email: l.sellerEmail, googleSub: l.sellerGoogleSub })} size={20} />
      <span className="truncate font-semibold text-snow">{l.seller}</span>
      {rep && rep.count > 0 && <Stars value={rep.avg} size={12} label={false} count={rep.count} />}
      {rep && rep.sales > 0 && <span className="whitespace-nowrap">· {rep.sales} venda{rep.sales > 1 ? "s" : ""}</span>}
    </span>
  );
}
