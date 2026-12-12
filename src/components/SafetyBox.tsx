import Link from "next/link";
import { RULES_BUYER, RULES_SELLER, RULES_ALL } from "@/lib/safety";

/** Caixa de regras de segurança (curta) para cada passo. */
export function SafetyBox({ who, title, pick, compact }: { who: "buyer" | "seller" | "all"; title?: string; pick?: number[]; compact?: boolean }) {
  const base = who === "buyer" ? RULES_BUYER : who === "seller" ? RULES_SELLER : RULES_ALL;
  const rules = pick ? pick.map((i) => base[i]).filter(Boolean) : base;
  return (
    <aside aria-label="Regras de segurança" className="rounded-xl border border-brand/35 bg-[#3B0710]/40 p-4">
      <p className="flex items-center gap-2 text-sm font-extrabold text-white">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#C6283D" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z" /><path d="M9 12l2 2 4-4" /></svg>
        {title ?? (who === "buyer" ? "Regras de segurança para quem compra" : who === "seller" ? "Regras de segurança para quem vende" : "Regras de segurança")}
      </p>
      <ul className="mt-2 flex flex-col gap-1.5">
        {rules.map((r) => (
          <li key={r.t} className="text-sm leading-snug text-snow">
            <b className="text-white">{r.t}.</b>{!compact && <> {r.d}</>}
          </li>
        ))}
      </ul>
      <Link href="/seguranca" className="mt-2 inline-block text-xs font-bold text-brand-bright hover:underline">Ver todas as regras de segurança →</Link>
    </aside>
  );
}
