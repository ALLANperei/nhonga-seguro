import Link from "next/link";
import { marketplaceQuery, searchPublished, leafCategories, PAGE_SIZE, SORT_LABEL, type SortKey } from "@/server/listings";
import { ButtonLink, Card, inputCls } from "@/components/ui";
import { SearchBox } from "@/components/SearchBox";
import { ListingList } from "@/components/ListingList";
import { reputationOf } from "@/server/reviews";
import { currentUser } from "@/server/session";

export const metadata = { title: "Marketplace" };

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const raw = await searchParams;
  const one = (k: string) => (typeof raw[k] === "string" ? (raw[k] as string) : undefined);
  const params = marketplaceQuery.parse(Object.fromEntries(["categoria", "q", "ordem", "min", "max", "fotos", "verificados", "destaque", "periodo", "pagina"].map((k) => [k, one(k)])));
  const grid = one("vista") === "grelha";
  const [groups, { rows, total }, me] = await Promise.all([leafCategories(), searchPublished(params), currentUser()]);
  const reps = await reputationOf(rows.map((r) => r.sellerId));
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const keep = (p: Record<string, string | number | undefined>) => {
    const u = new URLSearchParams();
    const m: Record<string, string | number | undefined> = { ...params, vista: grid ? "grelha" : undefined, ...p };
    for (const [k, v] of Object.entries(m)) if (v !== undefined && v !== "" && !(k === "ordem" && v === "recentes") && !(k === "pagina" && v === 1)) u.set(k, String(v));
    const s = u.toString();
    return s ? `/marketplace?${s}` : "/marketplace";
  };
  const chip = (active: boolean) => `press whitespace-nowrap rounded-full border px-4 py-2 text-sm font-semibold ${active ? "border-brand-bright bg-burgundy text-white" : "border-line bg-ink-900 text-snow hover:border-line-strong"}`;
  const activeFilters = [params.min || params.max, params.fotos, params.verificados, params.destaque, params.periodo].filter(Boolean).length;
  const hidden = { categoria: params.categoria, ordem: params.ordem !== "recentes" ? params.ordem : undefined, min: params.min, max: params.max, fotos: params.fotos, verificados: params.verificados, destaque: params.destaque, periodo: params.periodo, vista: grid ? "grelha" : undefined };
  const catName = params.categoria ? groups.flatMap((g) => [g, ...g.children]).find((c) => c.slug === params.categoria)?.name : undefined;

  return (
    <main className="mx-auto flex max-w-6xl flex-col gap-6 px-5 py-10">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-4xl font-extrabold tracking-tight">{catName ?? "Marketplace"}</h1>
          <p className="mt-1 text-sm text-muted">{total} anúncio{total === 1 ? "" : "s"}{params.q ? ` para "${params.q}"` : ""} · pagamento sempre protegido pela Nhonga</p>
        </div>
        {!me?.isAdmin && <ButtonLink href="/anuncios/novo" className="px-6">VENDER</ButtonLink>}
      </div>

      <SearchBox action="/marketplace" scope="anuncios" placeholder="Pesquisar anúncios, categorias ou vendedores" defaultValue={params.q} hidden={hidden} />

      <nav aria-label="Categorias" className="-mx-5 flex gap-2 overflow-x-auto px-5 pb-1">
        <Link href={keep({ categoria: undefined, pagina: 1 })} className={chip(!params.categoria)}>Todas</Link>
        {groups.map((g) => <Link key={g.id} href={keep({ categoria: g.slug, pagina: 1 })} className={chip(params.categoria === g.slug || g.children.some((c) => c.slug === params.categoria))}>{g.name}</Link>)}
        <Link href="/categorias" className={chip(false)}>Ver todas →</Link>
      </nav>

      <details className="group rounded-(--radius-card) border border-line bg-ink-900" open={activeFilters > 0}>
        <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-5 py-3.5 font-bold [&::-webkit-details-marker]:hidden">
          <span className="flex items-center gap-2">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M4 6h16M7 12h10M10 18h4" /></svg>
            Filtros e ordem{activeFilters > 0 && <span className="rounded-full bg-brand px-2 text-xs text-on-brand">{activeFilters}</span>}
          </span>
          <span className="text-sm font-semibold text-muted">{SORT_LABEL[params.ordem as SortKey]}</span>
        </summary>
        <form action="/marketplace" className="grid gap-4 border-t border-line p-5 sm:grid-cols-2 lg:grid-cols-4">
          {params.q && <input type="hidden" name="q" value={params.q} />}
          {grid && <input type="hidden" name="vista" value="grelha" />}
          <label className="flex flex-col gap-1.5 text-[13px] font-semibold">Categoria
            <select name="categoria" defaultValue={params.categoria ?? ""} className={inputCls}>
              <option value="">Todas</option>
              {groups.map((g) => (
                <optgroup key={g.id} label={g.name}>
                  <option value={g.slug}>Tudo em {g.name}</option>
                  {g.children.map((c) => <option key={c.id} value={c.slug}>{c.name}</option>)}
                </optgroup>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1.5 text-[13px] font-semibold">Ordenar por
            <select name="ordem" defaultValue={params.ordem} className={inputCls}>
              {(Object.keys(SORT_LABEL) as SortKey[]).map((k) => <option key={k} value={k}>{SORT_LABEL[k]}</option>)}
            </select>
          </label>
          <fieldset className="flex flex-col gap-1.5"><legend className="mb-1.5 text-[13px] font-semibold">Preço (MT)</legend>
            <div className="flex items-center gap-2">
              <input name="min" inputMode="numeric" placeholder="Mín." defaultValue={params.min} aria-label="Preço mínimo" className={inputCls} />
              <span className="text-muted">–</span>
              <input name="max" inputMode="numeric" placeholder="Máx." defaultValue={params.max} aria-label="Preço máximo" className={inputCls} />
            </div>
          </fieldset>
          <label className="flex flex-col gap-1.5 text-[13px] font-semibold">Publicado
            <select name="periodo" defaultValue={params.periodo ?? ""} className={inputCls}>
              <option value="">Em qualquer altura</option><option value="24h">Últimas 24 horas</option><option value="7d">Últimos 7 dias</option><option value="30d">Últimos 30 dias</option>
            </select>
          </label>
          <div className="flex flex-wrap gap-x-5 gap-y-2 sm:col-span-2 lg:col-span-3">
            {([["fotos", "Só com fotos"], ["verificados", "Só vendedores verificados"], ["destaque", "Só em destaque"]] as const).map(([k, l]) => (
              <label key={k} className="flex min-h-11 items-center gap-2 text-sm font-semibold"><input type="checkbox" name={k} value="1" defaultChecked={!!params[k]} className="h-4 w-4 accent-[#C6283D]" />{l}</label>
            ))}
          </div>
          <div className="flex items-center gap-2">
            <button className="press min-h-11 flex-1 rounded-(--radius-control) bg-brand px-5 font-bold text-on-brand hover:bg-brand-bright">Aplicar</button>
            {activeFilters > 0 && <Link href={keep({ min: undefined, max: undefined, fotos: undefined, verificados: undefined, destaque: undefined, periodo: undefined, pagina: 1 })} className="px-2 text-sm font-semibold text-muted">Limpar</Link>}
          </div>
        </form>
      </details>

      <div className="flex items-center justify-end gap-1 text-sm font-semibold">
        <span className="mr-2 text-muted">Ver em</span>
        <Link href={keep({ vista: undefined })} aria-current={!grid} className={`rounded-lg px-3 py-1.5 ${!grid ? "bg-ink-800 text-white" : "text-muted"}`}>Lista</Link>
        <Link href={keep({ vista: "grelha" })} aria-current={grid} className={`rounded-lg px-3 py-1.5 ${grid ? "bg-ink-800 text-white" : "text-muted"}`}>Grelha</Link>
      </div>

      {rows.length === 0 ? (
        <Card className="flex flex-col items-center gap-3 p-10 text-center">
          <p className="text-lg font-bold">Não encontrámos anúncios.</p>
          <p className="text-muted">Experimente outra pesquisa ou retire filtros. Ou publique o que procura e os vendedores contactam-no.</p>
          {!me?.isAdmin && <ButtonLink href={`/pedidos/novo${params.q ? `?titulo=${encodeURIComponent(params.q)}` : ""}`}>Publicar pedido de compra</ButtonLink>}
        </Card>
      ) : <ListingList rows={rows} reps={reps} grid={grid} />}

      {pages > 1 && (
        <nav aria-label="Páginas" className="flex items-center justify-center gap-3 text-sm">
          {params.pagina > 1 && <Link href={keep({ pagina: params.pagina - 1 })} className="font-semibold">← Anterior</Link>}
          <span className="text-muted">Página {params.pagina} de {pages}</span>
          {params.pagina < pages && <Link href={keep({ pagina: params.pagina + 1 })} className="font-semibold">Seguinte →</Link>}
        </nav>
      )}
    </main>
  );
}
