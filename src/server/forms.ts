export type FormState = {
  error?: string;
  fieldErrors?: Record<string, string>;
  values?: Record<string, string>;
  notice?: string;
};

export const str = (fd: FormData, k: string, max = 5000) => {
  const v = fd.get(k);
  return typeof v === "string" ? v.slice(0, max) : "";
};

/** Só aceita caminhos internos ("/conta"), nunca "//site" nem URLs completas (evita redirecionamento aberto). */
export function safeNext(next: string | null | undefined, fallback = "/conta") {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.includes("\\") || next.length > 200) return fallback;
  return next;
}
