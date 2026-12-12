"use client";
import { useEffect, useState } from "react";

type BIP = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };

/** Regista o service worker e mostra o botão "Adicionar atalho" (ícone no ecrã inicial) quando o navegador o permite. */
export function InstallPrompt({ big = false }: { big?: boolean }) {
  const [evt, setEvt] = useState<BIP | null>(null);
  const [installed, setInstalled] = useState(false);
  useEffect(() => {
    if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => {});
    setInstalled(window.matchMedia("(display-mode: standalone)").matches);
    const h = (e: Event) => { e.preventDefault(); setEvt(e as BIP); };
    window.addEventListener("beforeinstallprompt", h);
    return () => window.removeEventListener("beforeinstallprompt", h);
  }, []);
  if (installed || !evt) return null;
  return (
    <button type="button" onClick={async () => { await evt.prompt(); setEvt(null); }}
      className={`press rounded-(--radius-control) border border-brand bg-brand font-bold text-on-brand hover:bg-brand-bright ${big ? "min-h-14 px-6 text-base" : "min-h-11 px-4 text-sm"}`}>
      Adicionar atalho ao ecrã inicial
    </button>
  );
}
