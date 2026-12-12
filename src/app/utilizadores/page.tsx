import Link from "next/link";
import { and, asc, eq, ilike, isNotNull, or, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { escapeLike } from "@/server/listings";
import { avatarOf, isAdminAccount } from "@/server/avatar";
import { reputationOf } from "@/server/reviews";
import { SearchBox } from "@/components/SearchBox";
import { Avatar } from "@/components/Avatar";
import { Stars } from "@/components/Stars";
import { Card, Pill } from "@/components/ui";

export const metadata = { title: "Pesquisar utilizadores" };

export default async function Utilizadores({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const q = ((await searchParams).q ?? "").trim().replace(/^@/, "").slice(0, 60);
  const base = and(eq(schema.users.status, "active"), isNotNull(schema.users.username));
  const where = q ? and(base, or(ilike(schema.users.username, `%${escapeLike(q)}%`), ilike(schema.users.displayName, `%${escapeLike(q)}%`))) : base;
  const rows = (await db.select({ id: schema.users.id, displayName: schema.users.displayName, username: schema.users.username, bio: schema.users.bio, avatarVersion: schema.users.avatarVersion, email: schema.users.email, googleSub: schema.users.googleSub, verified: schema.users.verified })
    .from(schema.users).where(where)
    .orderBy(q ? sql`case when ${schema.users.username} ilike ${`${escapeLike(q)}%`} or ${schema.users.displayName} ilike ${`${escapeLike(q)}%`} then 0 else 1 end` : sql`${schema.users.verified} desc`, asc(schema.users.displayName)).limit(41))
    .filter((u) => !isAdminAccount(u)).slice(0, 40);
  const reps = await reputationOf(rows.map((u) => u.id));
  return (
    <main className="mx-auto flex max-w-4xl flex-col gap-6 px-5 py-10">
      <div>
        <h1 className="text-4xl font-extrabold tracking-tight">Utilizadores</h1>
        <p className="mt-1 text-sm text-muted">Encontre vendedores e compradores pelo nome ou pelo @nome de utilizador.</p>
      </div>
      <SearchBox action="/utilizadores" scope="utilizadores" placeholder="Pesquisar por nome ou @utilizador" defaultValue={q} autoFocus={!q} />
      {rows.length === 0 ? <Card className="p-8 text-center text-muted">Ninguém encontrado com &ldquo;{q}&rdquo;.</Card> : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {rows.map((u) => {
            const r = reps.get(u.id)!;
            return (
              <li key={u.id}>
                <Link href={`/u/${u.username}`} className="press flex h-full items-center gap-3 rounded-xl border border-line bg-ink-900 p-4 text-white hover:border-line-strong">
                  <Avatar {...avatarOf(u)} size={52} />
                  <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="flex items-center gap-2"><b className="truncate">{u.displayName}</b>{u.verified && <Pill tone="ok">Verificado</Pill>}</span>
                    <span className="text-xs text-muted">@{u.username} · {r.sales} vendas</span>
                    {r.count > 0 ? <Stars value={r.avg} size={12} count={r.count} /> : u.bio ? <span className="truncate text-xs text-snow">{u.bio}</span> : null}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </main>
  );
}
