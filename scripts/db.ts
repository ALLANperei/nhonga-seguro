// Ligação usada pelos scripts (migrar, categorias, revisão). Funciona com PostgreSQL ou PGlite.
import { Pool } from "pg";
import { PGlite } from "@electric-sql/pglite";

export type Q = { query: (sql: string, params?: unknown[]) => Promise<{ rows: Record<string, unknown>[]; rowCount: number }> };

export async function withDb<T>(fn: (q: Q) => Promise<T>, opts: { transaction?: boolean } = {}): Promise<T> {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("Falta DATABASE_URL no ficheiro .env");
  if (url.startsWith("pglite:")) {
    const lite = new PGlite(url.slice("pglite:".length));
    const wrap = (c: { query: PGlite["query"] }): Q => ({
      query: async (s, p) => { const r = await c.query<Record<string, unknown>>(s, p as unknown[]); return { rows: r.rows, rowCount: r.affectedRows ?? r.rows.length }; },
    });
    try {
      return opts.transaction ? await lite.transaction((tx) => fn(wrap(tx))) : await fn(wrap(lite));
    } finally { await lite.close(); }
  }
  const pool = new Pool({ connectionString: url });
  const client = await pool.connect();
  const q: Q = { query: async (s, p) => { const r = await client.query(s, p as unknown[]); return { rows: r.rows, rowCount: r.rowCount ?? 0 }; } };
  try {
    if (!opts.transaction) return await fn(q);
    await client.query("BEGIN");
    try { const out = await fn(q); await client.query("COMMIT"); return out; }
    catch (e) { await client.query("ROLLBACK"); throw e; }
  } finally { client.release(); await pool.end(); }
}
