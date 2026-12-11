import "server-only";
import { eq, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { randomToken } from "@/lib/crypto";

function baseUsername(s: string) {
  const b = s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9_]/g, "").slice(0, 20);
  return b.length >= 3 ? b : "nhonga";
}

/** Encontra ou cria a conta ligada a esta identidade Google. */
export async function upsertGoogleUser(p: { sub: string; email: string; name: string }) {
  const [bySub] = await db.select({ id: schema.users.id, status: schema.users.status }).from(schema.users)
    .where(eq(schema.users.googleSub, p.sub)).limit(1);
  if (bySub) {
    await db.update(schema.users).set({ email: p.email, updatedAt: new Date() }).where(eq(schema.users.id, bySub.id));
    return { ...bySub, created: false };
  }
  const base = baseUsername(p.email.split("@")[0]);
  for (let i = 0; i < 5; i++) {
    const username = i === 0 ? base : `${base}${randomToken(3).replace(/[^a-z0-9]/gi, "").toLowerCase().slice(0, 4)}`;
    const taken = await db.select({ id: schema.users.id }).from(schema.users)
      .where(sql`lower(${schema.users.username}) = ${username}`).limit(1);
    if (taken.length) continue;
    const [u] = await db.insert(schema.users).values({
      googleSub: p.sub, email: p.email, displayName: p.name.slice(0, 80), username,
      status: "active",
    }).returning({ id: schema.users.id, status: schema.users.status });
    return { ...u, created: true };
  }
  throw new Error("Não foi possível criar o nome de utilizador");
}
