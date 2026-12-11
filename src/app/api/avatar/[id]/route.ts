import { eq } from "drizzle-orm";
import { db, schema } from "@/db";

// Foto de perfil: pública (aparece nos anúncios e nas salas). O ?v= muda a cada troca, por isso pode ficar em cache.
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return new Response("Não encontrado", { status: 404 });
  const [row] = await db.select({ avatar: schema.users.avatar }).from(schema.users).where(eq(schema.users.id, id)).limit(1);
  if (!row?.avatar) return new Response("Não encontrado", { status: 404 });
  const body = Buffer.from(row.avatar, "base64");
  return new Response(body, {
    headers: { "Content-Type": "image/webp", "Content-Length": String(body.length), "X-Content-Type-Options": "nosniff",
      "Cache-Control": "public, max-age=604800, immutable" },
  });
}
