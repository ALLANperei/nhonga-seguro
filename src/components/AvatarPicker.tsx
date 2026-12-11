"use client";
import { useEffect, useRef, useState } from "react";

/** Escolher a foto de perfil: reduz no telemóvel (máx. 800 px) antes de enviar e mostra a pré-visualização. */
export function AvatarPicker() {
  const real = useRef<HTMLInputElement>(null);
  const [url, setUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);

  async function pick(f: File | undefined) {
    if (!f || !real.current) return;
    setBusy(true);
    let out = f;
    try {
      if (/^image\/(jpeg|png|webp)$/.test(f.type)) {
        const bmp = await createImageBitmap(f, { imageOrientation: "from-image" } as ImageBitmapOptions);
        const scale = Math.min(1, 800 / Math.max(bmp.width, bmp.height));
        const c = document.createElement("canvas");
        c.width = Math.round(bmp.width * scale); c.height = Math.round(bmp.height * scale);
        c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
        const blob: Blob | null = await new Promise((r) => c.toBlob(r, "image/jpeg", 0.88));
        if (blob) out = new File([blob], "perfil.jpg", { type: "image/jpeg" });
      }
    } catch { /* envia o original; o servidor valida */ }
    const dt = new DataTransfer(); dt.items.add(out); real.current.files = dt.files;
    setUrl(URL.createObjectURL(out));
    setBusy(false);
  }

  return (
    <div className="flex items-center gap-4">
      <input ref={real} type="file" name="avatar" hidden tabIndex={-1} aria-hidden="true" />
      {url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={url} alt="Pré-visualização" className="size-20 rounded-full border border-line object-cover" />
      ) : (
        <span className="flex size-20 items-center justify-center rounded-full border border-dashed border-line-strong text-2xl text-muted" aria-hidden="true">+</span>
      )}
      <label className="press inline-flex h-11 cursor-pointer items-center rounded-(--radius-control) border border-line bg-ink-800 px-4 text-sm font-semibold text-white hover:border-line-strong">
        {busy ? "A preparar…" : url ? "Escolher outra" : "Escolher foto"}
        <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={(e) => pick(e.target.files?.[0])} />
      </label>
    </div>
  );
}
