"use client";
import { useState } from "react";

export function Gallery({ ids, title }: { ids: string[]; title: string }) {
  const [i, setI] = useState(0);
  if (!ids.length) return null;
  return (
    <div className="flex flex-col gap-2">
      <div className="aspect-[4/3] overflow-hidden rounded-(--radius-card) border border-line bg-ink-900">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={`/api/imagens/${ids[i]}`} alt={`${title}, foto ${i + 1} de ${ids.length}`} className="size-full object-contain" />
      </div>
      {ids.length > 1 && (
        <div className="flex gap-2 overflow-x-auto pb-1">
          {ids.map((id, j) => (
            <button key={id} type="button" onClick={() => setI(j)} aria-label={`Ver foto ${j + 1}`} aria-pressed={i === j}
              className={`size-16 shrink-0 overflow-hidden rounded-lg border-2 ${i === j ? "border-brand-bright" : "border-transparent opacity-70 hover:opacity-100"}`}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={`/api/imagens/${id}`} alt="" className="size-full object-cover" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
