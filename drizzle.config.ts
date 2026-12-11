import { defineConfig } from "drizzle-kit";
// Lê o .env automaticamente (Node 20.12+).
try { process.loadEnvFile(); } catch { /* sem .env: usa as variáveis do sistema */ }
export default defineConfig({
  schema: "./src/db/schema.ts",
  out: "./drizzle",
  dialect: "postgresql",
  dbCredentials: { url: process.env.DATABASE_URL! },
});
