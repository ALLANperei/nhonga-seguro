"use client";
import { useEffect, useRef, useState } from "react";

const MAX = 5;

/** Reduz a foto no telemóvel antes de enviar (máx. 1600 px, JPEG), para poupar dados móveis. */
async function shrink(file: File): Promise<File> {
  try {
    if (!/^image\/(jpeg|png|webp)$/.test(file.type)) return file;
    const bmp = await createImageBitmap(file, { imageOrientation: "from-image" } as ImageBitmapOptions);
    const scale = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
    if (scale === 1 && file.size < 900_000) return file;
    const c = document.createElement("canvas");
    c.width = Math.round(bmp.width * scale); c.height = Math.round(bmp.height * scale);
    c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
    const blob: Blob | null = await new Promise((r) => c.toBlob(r, "image/jpeg", 0.85));
    return blob ? new File([blob], file.name.replace(/\.\w+$/, "") + ".jpg", { type: "image/jpeg" }) : file;
  } catch {
    return file;
  }
}

export function ImagePicker({ error }: { error?: string }) {
  const [files, setFiles] = useState<File[]>([]);
  const [urls, setUrls] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const real = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const u = files.map((f) => URL.createObjectURL(f));
    setUrls(u);
    // O campo real (name="images") recebe exatamente as fotos escolhidas.
    if (real.current) {
      const dt = new DataTransfer();
      files.forEach((f) => dt.items.add(f));
      real.current.files = dt.files;
    }
    return () => u.forEach((x) => URL.revokeObjectURL(x));
  }, [files]);

  async function add(list: FileList | null) {
    if (!list?.length) return;
    setBusy(true);
    const picked = Array.from(list).slice(0, MAX - files.length);
    const small = await Promise.all(picked.map(shrink));
    setFiles((prev) => [...prev, ...small].slice(0, MAX));
    setBusy(false);
  }

  return (
    <div className="flex flex-col gap-2">
      <span className="text-[13px] font-semibold text-snow">Fotos do produto (até {MAX})</span>
      <input ref={real} type="file" name="images" multiple hidden tabIndex={-1} aria-hidden="true" />
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
        {urls.map((u, i) => (
          <div key={u} className="relative aspect-square overflow-hidden rounded-xl border border-line bg-ink-800">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={u} alt={`Foto ${i + 1}`} className="size-full object-cover" />
            {i === 0 && <span className="absolute left-1 top-1 rounded-md bg-black/70 px-1.5 py-0.5 text-[10px] font-bold">Principal</span>}
            <button type="button" aria-label={`Remover foto ${i + 1}`} onClick={() => setFiles((p) => p.filter((_, j) => j !== i))}
              className="absolute right-1 top-1 flex size-8 items-center justify-center rounded-full bg-black/75 text-lg leading-none text-on-brand hover:bg-brand">×</button>
          </div>
        ))}
        {files.length < MAX && (
          <label className="press flex aspect-square cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-line-strong bg-ink-900 text-center text-xs font-semibold text-muted hover:border-brand-bright hover:text-white">
            <span className="text-2xl leading-none">+</span>
            {busy ? "A preparar…" : "Adicionar foto"}
            <input type="file" accept="image/jpeg,image/png,image/webp" multiple className="sr-only"
              onChange={(e) => { add(e.currentTarget.files); e.currentTarget.value = ""; }} />
          </label>
        )}
      </div>
      {error ? <p role="alert" className="text-[13px] text-danger">{error}</p>
        : <p className="text-xs text-muted">A primeira foto é a principal. JPG, PNG ou WEBP. Mostre o produto real, sem dados pessoais visíveis.</p>}
    </div>
  );
}
