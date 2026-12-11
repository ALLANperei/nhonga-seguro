"use client";
import { useState } from "react";

export function CopyButton({ text, label = "Copiar" }: { text: string; label?: string }) {
  const [ok, setOk] = useState(false);
  return (
    <button type="button" aria-label={`${label}: ${text}`}
      onClick={async () => { try { await navigator.clipboard.writeText(text); setOk(true); setTimeout(() => setOk(false), 1600); } catch { /* sem permissão */ } }}
      className="press min-h-11 min-w-20 rounded-[10px] border border-line bg-ink-800 px-3 text-sm font-semibold text-snow hover:bg-ink-700">
      {ok ? "Copiado" : label}
    </button>
  );
}
