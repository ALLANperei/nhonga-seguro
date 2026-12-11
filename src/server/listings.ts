import "server-only";
import { and, asc, desc, eq, ilike, or, sql, type SQL } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";

export const SORTS = {
  recentes: desc(schema.listings.publishedAt),
  "preco-asc": asc(schema.listings.priceCents),
  "preco-desc": desc(schema.listings.priceCents),
} as const;
export type SortKey = keyof typeof SORTS;
export const PAGE_SIZE = 12;

/** Escapa % e _ para que a pesquisa seja texto literal no ILIKE. */
export const escapeLike = (s: string) => s.replace(/[\\%_]/g, (c) => "\\" + c);

export const marketplaceQuery = z.object({
  categoria: z.string().regex(/^[a-z0-9-]{1,60}$/).optional().catch(undefined),
  q: z.string().trim().max(80).optional().catch(undefined),
  ordem: z.enum(["recentes", "preco-asc", "preco-desc"]).default("recentes").catch("recentes"),
  pagina: z.coerce.number().int().min(1).max(500).default(1).catch(1),
});

export async function listCategories() {
  return db.select().from(schema.categories).orderBy(asc(schema.categories.sortOrder), asc(schema.categories.id));
}

export async function searchPublished(params: z.infer<typeof marketplaceQuery>) {
  const where: SQL[] = [eq(schema.listings.status, "published")];
  if (params.categoria) {
    const [cat] = await db.select({ id: schema.categories.id }).from(schema.categories)
      .where(eq(schema.categories.slug, params.categoria)).limit(1);
    if (!cat) return { rows: [], total: 0 };
    // Inclui as subcategorias.
    where.push(or(eq(schema.categories.id, cat.id), eq(schema.categories.parentId, cat.id))!);
  }
  if (params.q) {
    const term = `%${escapeLike(params.q)}%`;
    where.push(or(ilike(schema.listings.title, term), ilike(schema.listings.description, term))!);
  }
  const cond = and(...where);
  const rows = await db.select({
    id: schema.listings.id, title: schema.listings.title, priceCents: schema.listings.priceCents,
    publishedAt: schema.listings.publishedAt, category: schema.categories.name,
    seller: schema.users.displayName, sellerId: schema.users.id, sellerAvatarVersion: schema.users.avatarVersion,
    sellerEmail: schema.users.email, sellerGoogleSub: schema.users.googleSub, sellerVerified: sql<boolean>`(${schema.users.phoneVerifiedAt} is not null or ${schema.users.googleSub} is not null)`,
    coverId: sql<string | null>`(select li.id from listing_images li where li.listing_id = ${schema.listings.id} order by li.position limit 1)`,
  }).from(schema.listings)
    .innerJoin(schema.categories, eq(schema.categories.id, schema.listings.categoryId))
    .innerJoin(schema.users, eq(schema.users.id, schema.listings.sellerId))
    .where(cond).orderBy(SORTS[params.ordem], desc(schema.listings.id))
    .limit(PAGE_SIZE).offset((params.pagina - 1) * PAGE_SIZE);
  const [{ n }] = await db.select({ n: sql<number>`count(*)::int` }).from(schema.listings)
    .innerJoin(schema.categories, eq(schema.categories.id, schema.listings.categoryId)).where(cond);
  return { rows, total: n };
}

/**
 * Um anúncio publicado é visível para todos. Um anúncio por publicar ou rejeitado
 * só é visível para o próprio vendedor. A verificação é sempre feita aqui, no servidor.
 */
export async function getListingForViewer(id: string, viewerId: string | null, viewerIsAdmin = false) {
  if (!z.string().uuid().safeParse(id).success) return null;
  const [row] = await db.select({
    id: schema.listings.id, title: schema.listings.title, description: schema.listings.description,
    priceCents: schema.listings.priceCents, deliveryConditions: schema.listings.deliveryConditions,
    status: schema.listings.status, reviewNote: schema.listings.reviewNote,
    createdAt: schema.listings.createdAt, publishedAt: schema.listings.publishedAt,
    category: schema.categories.name, categorySlug: schema.categories.slug,
    sellerId: schema.users.id, sellerName: schema.users.displayName, sellerUsername: schema.users.username,
    sellerSince: schema.users.createdAt, sellerPhoneVerified: sql<boolean>`${schema.users.phoneVerifiedAt} is not null`,
    sellerAvatarVersion: schema.users.avatarVersion, sellerEmail: schema.users.email, sellerGoogleSub: schema.users.googleSub,
  }).from(schema.listings)
    .innerJoin(schema.categories, eq(schema.categories.id, schema.listings.categoryId))
    .innerJoin(schema.users, eq(schema.users.id, schema.listings.sellerId))
    .where(eq(schema.listings.id, id)).limit(1);
  if (!row) return null;
  if (row.status !== "published" && row.sellerId !== viewerId && !viewerIsAdmin) return null;
  const imgs = await db.select({ id: schema.listingImages.id }).from(schema.listingImages)
    .where(eq(schema.listingImages.listingId, row.id)).orderBy(asc(schema.listingImages.position));
  return { ...row, imageIds: imgs.map((i) => i.id) };
}

export async function listMyListings(userId: string) {
  return db.select({ id: schema.listings.id, title: schema.listings.title, status: schema.listings.status, priceCents: schema.listings.priceCents })
    .from(schema.listings).where(eq(schema.listings.sellerId, userId)).orderBy(desc(schema.listings.createdAt)).limit(50);
}

export async function leafCategories() {
  const all = await listCategories();
  const parents = all.filter((c) => c.parentId === null);
  return parents.map((p) => ({ ...p, children: all.filter((c) => c.parentId === p.id) }));
}

