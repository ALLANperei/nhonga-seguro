import { suggest, type Scope } from "@/server/suggest";

export const dynamic = "force-dynamic";
const SCOPES = new Set(["tudo", "anuncios", "pedidos", "utilizadores"]);

export async function GET(req: Request) {
  const u = new URL(req.url);
  const q = (u.searchParams.get("q") ?? "").slice(0, 60);
  const scope = (SCOPES.has(u.searchParams.get("tipo") ?? "") ? u.searchParams.get("tipo") : "tudo") as Scope;
  const limit = Math.min(20, Math.max(1, Number(u.searchParams.get("limite")) || 8));
  const items = q.trim() ? await suggest(q, scope, limit) : [];
  return Response.json({ items }, { headers: { "Cache-Control": "private, max-age=20" } });
}
