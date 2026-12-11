import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { currentUser } from "@/server/session";

// Foto de anúncio: pública se o anúncio estiver publicado; caso contrário só o vendedor e a administração a veem.
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return new Response("Não encontrado", { status: 404 });
  const [row] = await db.select({ data: schema.listingImages.data, size: schema.listingImages.size, status: schema.listings.status, sellerId: schema.listings.sellerId })
    .from(schema.listingImages).innerJoin(schema.listings, eq(schema.listings.id, schema.listingImages.listingId))
    .where(eq(schema.listingImages.id, id)).limit(1);
  if (!row) return new Response("Não encontrado", { status: 404 });
  const isPublic = row.status === "published";
  if (!isPublic) {
    const me = await currentUser();
    if (!me || (me.id !== row.sellerId && !me.isAdmin)) return new Response("Não encontrado", { status: 404 });
  }
  return new Response(Buffer.from(row.data, "base64"), {
    headers: {
      "Content-Type": "image/webp", "Content-Length": String(row.size), "X-Content-Type-Options": "nosniff",
      "Cache-Control": isPublic ? "public, max-age=86400, immutable" : "private, no-store",
    },
  });
}
