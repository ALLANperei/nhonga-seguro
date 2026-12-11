import "server-only";
import sharp from "sharp";
import { sniffMime } from "./files";

export const MAX_IMAGES = 5;
export const MAX_IMAGE_BYTES = 8 * 1024 * 1024;

export type ProcessedImage = { data: Buffer; width: number; height: number };

/**
 * Valida (pela assinatura do ficheiro) e reduz a foto: roda conforme o telemóvel, máximo 1280 px,
 * WEBP qualidade 80, sem metadados (remove localização GPS e dados da câmara).
 */
export async function processListingImages(entries: FormDataEntryValue[]): Promise<{ ok: true; images: ProcessedImage[] } | { ok: false; error: string }> {
  const files = entries.filter((v): v is File => typeof v !== "string" && v.size > 0);
  if (files.length > MAX_IMAGES) return { ok: false, error: `No máximo ${MAX_IMAGES} fotos por anúncio.` };
  const out: ProcessedImage[] = [];
  for (const f of files) {
    if (f.size > MAX_IMAGE_BYTES) return { ok: false, error: "Cada foto pode ter no máximo 8 MB." };
    const buf = Buffer.from(await f.arrayBuffer());
    const mime = sniffMime(buf);
    if (!mime || mime === "application/pdf") return { ok: false, error: "Só aceitamos fotos JPG, PNG ou WEBP." };
    try {
      const { data, info } = await sharp(buf, { limitInputPixels: 40_000_000 })
        .rotate().resize({ width: 1280, height: 1280, fit: "inside", withoutEnlargement: true })
        .webp({ quality: 80 }).toBuffer({ resolveWithObject: true });
      out.push({ data, width: info.width, height: info.height });
    } catch {
      return { ok: false, error: "Uma das fotos está danificada. Escolha outra." };
    }
  }
  return { ok: true, images: out };
}
