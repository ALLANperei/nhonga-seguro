import Link from "next/link";
import { marketplaceQuery, searchPublished, leafCategories, PAGE_SIZE } from "@/server/listings";
import { ButtonLink, Card, inputCls } from "@/components/ui";
import { formatMzn } from "@/lib/money";
import { Avatar } from "@/components/Avatar";
import { avatarOf } from "@/server/avatar";

export const metadata = { title: "Marketplace" };

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const raw = await searchParams;
  const one = (k: string) => (typeof raw[k] === "string" ? (raw[k] as string) : undefined);
  const params = marketplaceQuery.parse({ categoria: one("categoria"), q: one("q"), ordem: one("ordem"), pagina: one("pagina") });
  const [groups, { rows, total }] = await Promise.all([leafCategories(), searchPublished(params)]);
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const link = (p: Partial<typeof params>) => {
    const u = new URLSearchParams();
    const m = { ...params, ...p };
    if (m.categoria) u.set("categoria", m.categoria);
    if (m.q) u.set("q", m.q);
    if (m.ordem !== "recentes") u.set("ordem", m.ordem);
    if (m.pagina > 1) u.set("pagina", String(m.pagina));
    const s = u.toString();
    return s ? `/marketplace?${s}` : "/marketplace";
  };
  const chip = (active: boolean) => `press whitespace-nowrap rounded-full border px-4 py-2 text-sm font-semibold ${active ? "border-brand-bright bg-burgundy text-white" : "border-line bg-ink-900 text-snow hover:border-line-strong"}`;

  return (
    <main className="mx-auto flex max-w-6xl flex-col gap-8 px-5 py-12">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="text-4xl font-extrabold tracking-tight">Marketplace</h1>
        <ButtonLink href="/anuncios/novo" variant="secondary">Vender</ButtonLink>
      </div>
      <form action="/marketplace" className="flex flex-wrap gap-3" role="search">
        {params.categoria && <input type="hidden" name="categoria" value={params.categoria} />}
        <label htmlFor="q" className="sr-only">Pesquisar</label>
        <input id="q" name="q" defaultValue={params.q} maxLength={80} placeholder="Pesquisar anúncios" className={`${inputCls} flex-[999_1_260px]`} />
        <label htmlFor="ordem" className="sr-only">Ordenar</label>
        <select id="ordem" name="ordem" defaultValue={params.ordem} className={`${inputCls} flex-[1_1_180px]`}>
          <option value="recentes">Mais recentes</option>
          <option value="preco-asc">Preço: mais baixo</option>
          <option value="preco-desc">Preço: mais alto</option>
        </select>
        <button className="press min-h-11 rounded-(--radius-control) border border-line bg-ink-800 px-5 font-bold hover:bg-ink-700">Pesquisar</button>
      </form>
      <nav aria-label="Categorias" className="-mx-5 flex gap-2 overflow-x-auto px-5 pb-1">
        <Link href={link({ categoria: undefined, pagina: 1 })} className={chip(!params.categoria)}>Todas</Link>
        {groups.map((g) => <Link key={g.id} href={link({ categoria: g.slug, pagina: 1 })} className={chip(params.categoria === g.slug)}>{g.name}</Link>)}
      </nav>

      {rows.length === 0 ? (
        <Card className="p-10 text-center">
          <p className="text-lg font-bold">Ainda não há anúncios aqui.</p>
          <p className="mt-2 text-muted">{params.q ? "Experimente outra pesquisa ou outra categoria." : "Seja o primeiro a anunciar nesta categoria."}</p>
        </Card>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {rows.map((l) => (
            <li key={l.id}>
              <Link href={`/anuncios/${l.id}`} className="press flex h-full flex-col overflow-hidden rounded-(--radius-card) border border-line bg-ink-800 text-white hover:border-line-strong">
                <div className="relative flex aspect-[4/3] items-end bg-[linear-gradient(160deg,var(--color-burgundy),var(--color-ink-900))] p-3.5">
                  {l.coverId && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={`/api/imagens/${l.coverId}`} alt="" loading="lazy" className="absolute inset-0 size-full object-cover" />
                  )}
                  <span className="relative rounded-full bg-black/60 px-2.5 py-1 text-xs font-bold text-snow">{l.category}</span>
                </div>
                <div className="flex flex-1 flex-col gap-2 p-5">
                  <span className="line-clamp-2 font-bold leading-snug break-words">{l.title}</span>
                  <span className="flex min-w-0 items-center gap-2 text-sm text-muted">
                    <Avatar {...avatarOf({ id: l.sellerId, displayName: l.seller, avatarVersion: l.sellerAvatarVersion, email: l.sellerEmail, googleSub: l.sellerGoogleSub })} size={24} />
                    <span className="truncate">{l.seller}{l.sellerVerified ? " · conta verificada" : ""}</span>
                  </span>
                  <span className="mt-auto pt-2 text-xl font-extrabold">{formatMzn(l.priceCents)}</span>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {pages > 1 && (
        <nav aria-label="Páginas" className="flex items-center justify-center gap-3 text-sm">
          {params.pagina > 1 && <Link href={link({ pagina: params.pagina - 1 })} className="font-semibold">← Anterior</Link>}
          <span className="text-muted">Página {params.pagina} de {pages}</span>
          {params.pagina < pages && <Link href={link({ pagina: params.pagina + 1 })} className="font-semibold">Seguinte →</Link>}
        </nav>
      )}
    </main>
  );
}
