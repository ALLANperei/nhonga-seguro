import "server-only";
import { and, desc, eq, ilike, or, sql, type SQL } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { escapeLike } from "./listings";

export const requestsQuery = z.object({
  categoria: z.string().regex(/^[a-z0-9-]{1,60}$/).optional().catch(undefined),
  q: z.string().trim().max(80).optional().catch(undefined),
  orcamento: z.string().regex(/^\d{1,9}$/).optional().catch(undefined), // vendedor: "tenho isto a X MT" → pedidos cujo orçamento aceita X
  pagina: z.coerce.number().int().min(1).max(200).default(1).catch(1),
});
export const REQ_PAGE = 15;

export async function searchRequests(p: z.infer<typeof requestsQuery>) {
  const where: SQL[] = [eq(schema.purchaseRequests.status, "open")];
  if (p.categoria) {
    const [cat] = await db.select({ id: schema.categories.id }).from(schema.categories).where(eq(schema.categories.slug, p.categoria)).limit(1);
    if (!cat) return { rows: [], total: 0 };
    where.push(or(eq(schema.categories.id, cat.id), eq(schema.categories.parentId, cat.id))!);
  }
  if (p.q) { const t = `%${escapeLike(p.q)}%`; where.push(or(ilike(schema.purchaseRequests.title, t), ilike(schema.purchaseRequests.description, t))!); }
  if (p.orcamento) {
    const c = Number(p.orcamento) * 100;
    where.push(sql`(${schema.purchaseRequests.budgetMaxCents} is null or ${schema.purchaseRequests.budgetMaxCents} >= ${c}) and (${schema.purchaseRequests.budgetMinCents} is null or ${schema.purchaseRequests.budgetMinCents} <= ${c})`);
  }
  const cond = and(...where);
  const rows = await db.select({
    id: schema.purchaseRequests.id, title: schema.purchaseRequests.title, description: schema.purchaseRequests.description,
    min: schema.purchaseRequests.budgetMinCents, max: schema.purchaseRequests.budgetMaxCents, views: schema.purchaseRequests.views,
    createdAt: schema.purchaseRequests.createdAt, category: schema.categories.name,
    buyerId: schema.users.id, buyer: schema.users.displayName, buyerUsername: schema.users.username, buyerAv: schema.users.avatarVersion,
    buyerEmail: schema.users.email, buyerSub: schema.users.googleSub,
  }).from(schema.purchaseRequests)
    .innerJoin(schema.categories, eq(schema.categories.id, schema.purchaseRequests.categoryId))
    .innerJoin(schema.users, eq(schema.users.id, schema.purchaseRequests.buyerId))
    .where(cond).orderBy(desc(schema.purchaseRequests.createdAt)).limit(REQ_PAGE).offset((p.pagina - 1) * REQ_PAGE);
  const [{ n }] = await db.select({ n: sql<number>`count(*)::int` }).from(schema.purchaseRequests)
    .innerJoin(schema.categories, eq(schema.categories.id, schema.purchaseRequests.categoryId)).where(cond);
  return { rows, total: n };
}

export function budgetText(min: number | null, max: number | null, fmt: (c: number) => string) {
  if (min && max) return `${fmt(min)} – ${fmt(max)}`;
  if (max) return `até ${fmt(max)}`;
  if (min) return `a partir de ${fmt(min)}`;
  return "A combinar";
}
