import "server-only";
import { createHash } from "node:crypto";
import { db, schema } from "@/db";

export const MAX_FILE = 3 * 1024 * 1024;

/** Confirma o tipo pelo conteúdo do ficheiro (assinatura), nunca pelo nome nem pelo tipo enviado pelo navegador. */
export function sniffMime(b: Buffer): string | null {
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b.length >= 8 && b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "image/png";
  if (b.length >= 12 && b.subarray(0, 4).toString("ascii") === "RIFF" && b.subarray(8, 12).toString("ascii") === "WEBP") return "image/webp";
  if (b.length >= 5 && b.subarray(0, 5).toString("ascii") === "%PDF-") return "application/pdf";
  return null;
}

export type FileCheck = { ok: true; buf: Buffer; mime: string } | { ok: false; error: string } | { ok: "empty" };

export async function readUpload(v: FormDataEntryValue | null): Promise<FileCheck> {
  if (!v || typeof v === "string" || v.size === 0) return { ok: "empty" };
  if (v.size > MAX_FILE) return { ok: false, error: "Ficheiro maior que 3 MB." };
  const buf = Buffer.from(await v.arrayBuffer());
  const mime = sniffMime(buf);
  if (!mime) return { ok: false, error: "Só aceitamos JPG, PNG, WEBP ou PDF." };
  return { ok: true, buf, mime };
}

export async function storeFile(txId: string, uploaderId: string, kind: string, f: { buf: Buffer; mime: string }) {
  const [row] = await db.insert(schema.files).values({
    txId, uploaderId, kind, mime: f.mime, size: f.buf.length,
    sha256: createHash("sha256").update(f.buf).digest("hex"), data: f.buf.toString("base64"),
  }).returning({ id: schema.files.id, sha256: schema.files.sha256 });
  return row;
}
