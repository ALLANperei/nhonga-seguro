import "server-only";
import sharp from "sharp";
import { adminEmails } from "@/lib/env";
import { sniffMime } from "./files";

export type AvatarInfo = { name: string; src: string | null; brand: boolean };

/** Quem é administrador aparece sempre com o símbolo da Nhonga Seguro. */
export function isAdminAccount(u: { email: string | null; googleSub: string | null }) {
  return !!(u.googleSub && u.email && adminEmails().includes(u.email.toLowerCase()));
}

export function avatarOf(u: { id: string; displayName: string; avatarVersion: number; email: string | null; googleSub: string | null }): AvatarInfo {
  if (isAdminAccount(u)) return { name: "Nhonga Seguro", src: null, brand: true };
  return { name: u.displayName, src: u.avatarVersion > 0 ? `/api/avatar/${u.id}?v=${u.avatarVersion}` : null, brand: false };
}

/** Valida pela assinatura e recorta ao centro em 320x320 WEBP, sem metadados (sem GPS). */
export async function processAvatar(v: FormDataEntryValue | null): Promise<{ ok: true; data: Buffer } | { ok: false; error: string }> {
  if (!v || typeof v === "string" || v.size === 0) return { ok: false, error: "Escolha uma foto." };
  if (v.size > 8 * 1024 * 1024) return { ok: false, error: "A foto pode ter no máximo 8 MB." };
  const buf = Buffer.from(await v.arrayBuffer());
  const mime = sniffMime(buf);
  if (!mime || mime === "application/pdf") return { ok: false, error: "Só aceitamos fotos JPG, PNG ou WEBP." };
  try {
    const data = await sharp(buf, { limitInputPixels: 40_000_000 }).rotate()
      .resize(320, 320, { fit: "cover", position: "attention" }).webp({ quality: 82 }).toBuffer();
    return { ok: true, data };
  } catch {
    return { ok: false, error: "A foto está danificada. Escolha outra." };
  }
}
