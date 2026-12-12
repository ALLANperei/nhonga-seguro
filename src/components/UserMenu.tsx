"use client";
import { useEffect, useRef, type ReactNode } from "react";

/** Menu do avatar (Perfil, Conta, Sair). Fecha ao clicar fora ou com Esc. */
export function UserMenu({ trigger, children }: { trigger: ReactNode; children: ReactNode }) {
  const ref = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const close = (e: Event) => {
      const d = ref.current;
      if (!d?.open) return;
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !d.contains(e.target as Node)) d.open = false;
    };
    document.addEventListener("click", close);
    document.addEventListener("keydown", close);
    return () => { document.removeEventListener("click", close); document.removeEventListener("keydown", close); };
  }, []);
  return (
    <details ref={ref} className="group relative">
      <summary className="press flex min-h-11 cursor-pointer list-none items-center gap-2 rounded-(--radius-control) px-1.5 hover:bg-ink-800 [&::-webkit-details-marker]:hidden" aria-label="Menu da conta">
        {trigger}
      </summary>
      <div className="absolute right-0 top-[calc(100%+6px)] z-30 w-60 overflow-hidden rounded-xl border border-line bg-ink-900 p-1.5 shadow-(--shadow-sheet)" onClick={() => { if (ref.current) ref.current.open = false; }}>
        {children}
      </div>
    </details>
  );
}
