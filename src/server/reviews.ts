import "server-only";
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { db, schema } from "@/db";

export type Reputation = { avg: number | null; count: number; sales: number; purchases: number };

/** Reputação de um ou mais utilizadores: média das avaliações, nº de avaliações, vendas e compras concluídas. */
export async function reputationOf(userIds: string[]): Promise<Map<string, Reputation>> {
  const ids = [...new Set(userIds)].filter(Boolean);
  const out = new Map<string, Reputation>(ids.map((id) => [id, { avg: null, count: 0, sales: 0, purchases: 0 }]));
  if (!ids.length) return out;
  const [r, s] = await Promise.all([
    db.select({ id: schema.reviews.revieweeId, avg: sql<string>`avg(${schema.reviews.rating})`, n: sql<number>`count(*)::int` })
      .from(schema.reviews).where(inArray(schema.reviews.revieweeId, ids)).groupBy(schema.reviews.revieweeId),
    db.execute<{ id: string; sales: number; purchases: number }>(sql`
      select u.id, (select count(*)::int from transactions t where t.seller_id = u.id and t.status = 'completed') as sales,
             (select count(*)::int from transactions t where t.buyer_id = u.id and t.status = 'completed') as purchases
      from users u where u.id in (${sql.join(ids.map((i) => sql`${i}`), sql`, `)})`),
  ]);
  for (const x of r) { const o = out.get(x.id)!; o.avg = Math.round(Number(x.avg) * 10) / 10; o.count = x.n; }
  for (const x of s.rows) { const o = out.get(x.id)!; o.sales = x.sales; o.purchases = x.purchases; }
  return out;
}

export async function reviewsFor(userId: string, limit = 20) {
  return db.select({
    id: schema.reviews.id, rating: schema.reviews.rating, comment: schema.reviews.comment, role: schema.reviews.role, createdAt: schema.reviews.createdAt,
    reviewer: schema.users.displayName, reviewerUsername: schema.users.username, reviewerId: schema.users.id,
    reviewerAvatarVersion: schema.users.avatarVersion, reviewerEmail: schema.users.email, reviewerGoogleSub: schema.users.googleSub,
    txTitle: schema.transactions.title,
  }).from(schema.reviews)
    .innerJoin(schema.users, eq(schema.users.id, schema.reviews.reviewerId))
    .innerJoin(schema.transactions, eq(schema.transactions.id, schema.reviews.txId))
    .where(eq(schema.reviews.revieweeId, userId)).orderBy(desc(schema.reviews.createdAt)).limit(limit);
}

export async function myReviewFor(txId: string, reviewerId: string) {
  const [r] = await db.select().from(schema.reviews).where(and(eq(schema.reviews.txId, txId), eq(schema.reviews.reviewerId, reviewerId))).limit(1);
  return r ?? null;
}
