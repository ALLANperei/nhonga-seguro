import { suggest, type Scope } from "@/server/suggest";

export const dynamic = "force-dynamic";
const SCOPES = new Set(["tudo", "anuncios", "pedidos", "utilizadores"]);

export async function GET(req: Request) {
  const u = new URL(req.url);
  const q = (u.searchParams.get("q") ?? "").slice(0, 60);
  const scope = (SCOPES.has(u.searchParams.get("tipo") ?? "") ? u.searchParams.get("tipo") : "tudo") as Scope;
  const items = q.trim() ? await suggest(q, scope) : [];
  return Response.json({ items }, { headers: { "Cache-Control": "private, max-age=20" } });
}
