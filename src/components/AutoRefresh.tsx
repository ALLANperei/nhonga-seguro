"use client";
import { useRouter } from "next/navigation";
import { useEffect } from "react";

/** Atualiza a sala de 10 em 10 segundos enquanto o separador está visível. */
export function AutoRefresh({ seconds = 10 }: { seconds?: number }) {
  const router = useRouter();
  useEffect(() => {
    const id = setInterval(() => {
      if (document.visibilityState !== "visible") return;
      // Não interromper quem está a escrever num campo.
      const a = document.activeElement;
      if (a && (a.tagName === "TEXTAREA" || (a.tagName === "INPUT" && (a as HTMLInputElement).type !== "hidden")) && (a as HTMLInputElement).value) return;
      router.refresh();
    }, seconds * 1000);
    return () => clearInterval(id);
  }, [router, seconds]);
  return null;
}
