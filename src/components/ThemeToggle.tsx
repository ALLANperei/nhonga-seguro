"use client";
import { useEffect, useState } from "react";

/** Alterna entre tema escuro e claro. Guarda a escolha num cookie (o servidor já desenha a página no tema certo). */
export function ThemeToggle({ initial, className = "" }: { initial: "dark" | "light"; className?: string }) {
  const [theme, setTheme] = useState(initial);
  useEffect(() => {
    const sync = () => setTheme(document.documentElement.dataset.theme === "light" ? "light" : "dark");
    sync();
    window.addEventListener("nhonga:tema", sync);
    return () => window.removeEventListener("nhonga:tema", sync);
  }, []);
  function flip() {
    const next = theme === "light" ? "dark" : "light";
    document.documentElement.dataset.theme = next;
    document.cookie = `tema=${next}; path=/; max-age=31536000; samesite=lax`;
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", next === "light" ? "#f5f3f2" : "#090909");
    setTheme(next);
    window.dispatchEvent(new Event("nhonga:tema"));
  }
  const light = theme === "light";
  return (
    <button type="button" onClick={flip} aria-label={light ? "Mudar para o tema escuro" : "Mudar para o tema claro"} title={light ? "Tema escuro" : "Tema claro"}
      className={`press flex size-11 items-center justify-center rounded-(--radius-control) text-snow hover:bg-ink-800 ${className}`}>
      {light ? (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M21 12.8A9 9 0 1111.2 3a7 7 0 009.8 9.8z" /></svg>
      ) : (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4.2" /><path d="M12 2v2.2M12 19.8V22M4.9 4.9l1.6 1.6M17.5 17.5l1.6 1.6M2 12h2.2M19.8 12H22M4.9 19.1l1.6-1.6M17.5 6.5l1.6-1.6" /></svg>
      )}
    </button>
  );
}
