import { currentUser } from "@/server/session";
export const dynamic = "force-dynamic";
export async function GET() {
  const me = await currentUser();
  return new Response(me ? "ok" : "fora", { status: me ? 200 : 401, headers: { "Cache-Control": "no-store" } });
}
