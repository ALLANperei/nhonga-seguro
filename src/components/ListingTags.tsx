/** Etiquetas dos anúncios (inspiradas no Swapd, com palavras nossas). */
export type TagInput = { featured: boolean; sellerVerified: boolean; publishedAt: Date | null; views: number; hasPhotos?: boolean };

const STYLE = {
  destaque: "border-brand/50 bg-brand text-on-brand",
  verificado: "border-ok/30 bg-ok/10 text-ok",
  novo: "border-info/30 bg-info/10 text-info",
  popular: "border-pending/30 bg-pending/10 text-pending",
  protegido: "border-line bg-ink-800 text-snow",
};

export function listingTags(t: TagInput) {
  const out: { key: keyof typeof STYLE; label: string }[] = [];
  if (t.featured) out.push({ key: "destaque", label: "Destaque" });
  if (t.sellerVerified) out.push({ key: "verificado", label: "Vendedor verificado" });
  if (t.publishedAt && Date.now() - t.publishedAt.getTime() < 7 * 86400_000) out.push({ key: "novo", label: "Novo" });
  if (t.views >= 50) out.push({ key: "popular", label: "Popular" });
  return out;
}

export function ListingTags({ protectedTag = false, ...t }: TagInput & { protectedTag?: boolean }) {
  const tags = listingTags(t);
  if (protectedTag) tags.push({ key: "protegido", label: "Pagamento protegido" });
  if (!tags.length) return null;
  return (
    <span className="flex flex-wrap gap-1.5">
      {tags.map((x) => <span key={x.key} className={`rounded-full border px-2 py-0.5 text-[11px] font-bold ${STYLE[x.key]}`}>{x.label}</span>)}
    </span>
  );
}
