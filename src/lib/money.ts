// Valores guardados sempre em centavos (inteiros). Nunca em vírgula flutuante.

/** 3000000 → "30 000,00 MT" */
export function formatMzn(cents: number, withUnit = true): string {
  if (!Number.isSafeInteger(cents)) throw new Error("Valor inválido");
  const neg = cents < 0;
  const abs = Math.abs(cents);
  const whole = Math.floor(abs / 100).toString().replace(/\B(?=(\d{3})+(?!\d))/g, " ");
  const frac = (abs % 100).toString().padStart(2, "0");
  return `${neg ? "−" : ""}${whole},${frac}${withUnit ? " MT" : ""}`;
}

/**
 * Lê um valor escrito por uma pessoa ("30 000", "30.000,50", "30000.5") e devolve centavos.
 * Devolve null se o texto não for um valor válido.
 */
export function parseMznToCents(input: string): number | null {
  if (typeof input !== "string") return null;
  const s = input.trim().replace(/\s| /g, "").replace(/(MT|MZN)$/i, "");
  if (!s || s.length > 20 || !/^[\d.,]+$/.test(s)) return null;
  const lastSep = Math.max(s.lastIndexOf(","), s.lastIndexOf("."));
  let intPart = s, fracPart = "";
  if (lastSep !== -1 && s.length - lastSep - 1 <= 2) {
    intPart = s.slice(0, lastSep);
    fracPart = s.slice(lastSep + 1);
  }
  // Separadores de milhares só em grupos de 3 (ex.: 30.000 ou 30 000).
  if (!/^(\d+|\d{1,3}([.,]\d{3})+)$/.test(intPart)) return null;
  intPart = intPart.replace(/[.,]/g, "");
  if (!/^\d+$/.test(intPart) || !/^\d{0,2}$/.test(fracPart)) return null;
  const cents = Number(intPart) * 100 + Number(fracPart.padEnd(2, "0") || "0");
  return Number.isSafeInteger(cents) ? cents : null;
}
