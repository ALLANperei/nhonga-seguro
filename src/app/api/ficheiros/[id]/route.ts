import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { currentUser } from "@/server/session";
import { loadTxById } from "@/server/tx";

// Só as partes da transação e a administração podem abrir os anexos.
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const me = await currentUser();
  if (!me || !/^[0-9a-f-]{36}$/i.test(id)) return new Response("Não encontrado", { status: 404 });
  const [f] = await db.select().from(schema.files).where(eq(schema.files.id, id)).limit(1);
  if (!f || !(await loadTxById(f.txId, me))) return new Response("Não encontrado", { status: 404 });
  const ext = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "application/pdf": "pdf" }[f.mime] ?? "bin";
  return new Response(Buffer.from(f.data, "base64"), {
    headers: {
      "Content-Type": f.mime, "Content-Length": String(f.size), "X-Content-Type-Options": "nosniff",
      "Content-Disposition": `${f.mime === "application/pdf" ? "attachment" : "inline"}; filename="anexo-${f.id.slice(0, 8)}.${ext}"`,
      "Cache-Control": "private, no-store", "Content-Security-Policy": "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox",
    },
  });
}
