import "server-only";
import { drizzle as drizzlePg, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { drizzle as drizzleLite } from "drizzle-orm/pglite";
import { PGlite } from "@electric-sql/pglite";
import { Pool } from "pg";
import { env } from "@/lib/env";
import * as schema from "./schema";

type Db = NodePgDatabase<typeof schema>;
const g = globalThis as unknown as { __nhongaDb?: Db };

/**
 * DATABASE_URL=postgres://...  → PostgreSQL normal (produção).
 * DATABASE_URL=pglite:./.data/nhonga → PostgreSQL embutido num ficheiro local (só para desenvolvimento,
 * não precisa de instalar nada). Não usar em produção.
 */
function connect(): Db {
  const url = env().DATABASE_URL;
  if (url.startsWith("pglite:")) {
    if (process.env.NODE_ENV === "production" && process.env.ALLOW_PGLITE !== "1") {
      throw new Error("PGlite é só para desenvolvimento. Use PostgreSQL em produção.");
    }
    return drizzleLite(new PGlite(url.slice("pglite:".length)), { schema }) as unknown as Db;
  }
  return drizzlePg(new Pool({ connectionString: url, max: 10 }), { schema });
}

// Ligação criada só no primeiro uso (não durante o build).
export const db: Db = new Proxy({} as Db, {
  get(_t, prop) {
    g.__nhongaDb ??= connect();
    const v = (g.__nhongaDb as unknown as Record<string | symbol, unknown>)[prop];
    return typeof v === "function" ? (v as (...a: unknown[]) => unknown).bind(g.__nhongaDb) : v;
  },
});
export { schema };
