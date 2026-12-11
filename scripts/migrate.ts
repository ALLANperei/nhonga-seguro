// Aplica as migrações da pasta drizzle/ (PostgreSQL ou PGlite).
import { drizzle as drizzlePg } from "drizzle-orm/node-postgres";
import { migrate as migratePg } from "drizzle-orm/node-postgres/migrator";
import { drizzle as drizzleLite } from "drizzle-orm/pglite";
import { migrate as migrateLite } from "drizzle-orm/pglite/migrator";
import { PGlite } from "@electric-sql/pglite";
import { Pool } from "pg";
import { mkdirSync } from "node:fs";

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("Falta DATABASE_URL no ficheiro .env");
  if (url.startsWith("pglite:")) {
    const dir = url.slice("pglite:".length);
    mkdirSync(dir, { recursive: true });
    const lite = new PGlite(dir);
    await migrateLite(drizzleLite(lite), { migrationsFolder: "./drizzle" });
    await lite.close();
  } else {
    const pool = new Pool({ connectionString: url });
    await migratePg(drizzlePg(pool), { migrationsFolder: "./drizzle" });
    await pool.end();
  }
  console.log("Base de dados atualizada.");
}
main().catch((e) => { console.error(e); process.exit(1); });
