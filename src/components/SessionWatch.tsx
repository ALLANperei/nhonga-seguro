"use client";
import { useEffect } from "react";

/** Se a sessão for terminada noutro dispositivo, este sai logo (verifica a cada 20 s e ao voltar ao separador). */
export function SessionWatch() {
  useEffect(() => {
    let stop = false;
    const check = async () => {
      if (stop || document.visibilityState !== "visible") return;
      try {
        const r = await fetch("/api/sessao", { cache: "no-store" });
        if (r.status === 401) { stop = true; window.location.href = "/entrar?terminada=1"; }
      } catch { /* sem rede: tenta depois */ }
    };
    const t = setInterval(check, 20_000);
    document.addEventListener("visibilitychange", check);
    return () => { stop = true; clearInterval(t); document.removeEventListener("visibilitychange", check); };
  }, []);
  return null;
}
