import "server-only";
import { and, asc, desc, eq, ilike, isNotNull, or, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { adminEmails } from "@/lib/env";
import { formatMzn } from "@/lib/money";

export type Suggestion = { type: "anuncio" | "pedido" | "utilizador" | "categoria"; label: string; sub: string; href: string; avatar?: string | null; brand?: boolean };
export type Scope = "tudo" | "anuncios" | "pedidos" | "utilizadores";

const esc = (s: string) => s.replace(/[\\%_]/g, (c) => `\\${c}`);

/** Sugestões enquanto escreve: primeiro o que começa pelas letras (ex.: "P" → Página…), depois o que as contém. */
export async function suggest(qRaw: string, scope: Scope, limit = 8): Promise<Suggestion[]> {
  const q = qRaw.trim().replace(/^@/, "").slice(0, 60);
  if (!q) return [];
  const starts = `${esc(q)}%`, word = `% ${esc(q)}%`, any = `%${esc(q)}%`;
  const rank = (col: unknown) => sql<number>`case when ${col} ilike ${starts} then 0 when ${col} ilike ${word} then 1 else 2 end`;
  const out: Suggestion[] = [];
  const per = scope === "tudo" ? 4 : limit;
  const admins = adminEmails();

  if (scope === "tudo" || scope === "utilizadores") {
    const users = await db.select({ id: schema.users.id, name: schema.users.displayName, username: schema.users.username, av: schema.users.avatarVersion, email: schema.users.email, sub: schema.users.googleSub, verified: schema.users.verified })
      .from(schema.users)
      .where(and(eq(schema.users.status, "active"), isNotNull(schema.users.username), or(ilike(schema.users.username, any), ilike(schema.users.displayName, any))))
      .orderBy(rank(schema.users.username), rank(schema.users.displayName), asc(sql`lower(${schema.users.username})`)).limit(per + 2);
    for (const u of users) {
      if (u.sub && u.email && admins.includes(u.email.toLowerCase())) continue; // a administração não aparece nas pesquisas
      out.push({ type: "utilizador", label: u.name, sub: `@${u.username}${u.verified ? " · verificado" : ""}`, href: `/u/${u.username}`, avatar: u.av > 0 ? `/api/avatar/${u.id}?v=${u.av}` : null });
      if (out.filter((x) => x.type === "utilizador").length >= per) break;
    }
  }
  if (scope === "tudo" || scope === "anuncios") {
    const ls = await db.select({ id: schema.listings.id, title: schema.listings.title, price: schema.listings.priceCents, cat: schema.categories.name })
      .from(schema.listings).innerJoin(schema.categories, eq(schema.categories.id, schema.listings.categoryId))
      .where(and(eq(schema.listings.status, "published"), ilike(schema.listings.title, any)))
      .orderBy(rank(schema.listings.title), desc(schema.listings.featured), desc(schema.listings.views)).limit(per);
    for (const l of ls) out.push({ type: "anuncio", label: l.title, sub: `${l.cat} · ${formatMzn(l.price)}`, href: `/anuncios/${l.id}` });
  }
  if (scope === "tudo" || scope === "pedidos") {
    const rs = await db.select({ id: schema.purchaseRequests.id, title: schema.purchaseRequests.title, cat: schema.categories.name })
      .from(schema.purchaseRequests).innerJoin(schema.categories, eq(schema.categories.id, schema.purchaseRequests.categoryId))
      .where(and(eq(schema.purchaseRequests.status, "open"), ilike(schema.purchaseRequests.title, any)))
      .orderBy(rank(schema.purchaseRequests.title), desc(schema.purchaseRequests.createdAt)).limit(per);
    for (const r of rs) out.push({ type: "pedido", label: r.title, sub: `Pedido de compra · ${r.cat}`, href: `/pedidos/${r.id}` });
  }
  if (scope === "tudo") {
    const cs = await db.select({ slug: schema.categories.slug, name: schema.categories.name }).from(schema.categories)
      .where(ilike(schema.categories.name, any)).orderBy(rank(schema.categories.name)).limit(3);
    for (const c of cs) out.push({ type: "categoria", label: c.name, sub: "Categoria", href: `/marketplace?categoria=${c.slug}` });
  }
  return out.slice(0, scope === "tudo" ? 12 : limit);
}
