// Números móveis de Moçambique: +258 seguido de 9 dígitos começados por 82–87.
const MZ_MOBILE = /^8[2-7]\d{7}$/;

/** Devolve o número em formato E.164 (+258XXXXXXXXX) ou null se não for um número móvel válido. */
export function normalizeMzPhone(input: string): string | null {
  if (typeof input !== "string" || input.length > 30) return null;
  let digits = input.replace(/[\s\-().]/g, "");
  if (digits.startsWith("+")) digits = digits.slice(1);
  else if (digits.startsWith("00")) digits = digits.slice(2);
  if (!/^\d+$/.test(digits)) return null;
  if (digits.length === 12 && digits.startsWith("258")) digits = digits.slice(3);
  return MZ_MOBILE.test(digits) ? `+258${digits}` : null;
}

/** +258841234567 → "+258 84 123 4567" */
export function formatMzPhone(e164: string): string {
  const m = /^\+258(\d{2})(\d{3})(\d{4})$/.exec(e164);
  return m ? `+258 ${m[1]} ${m[2]} ${m[3]}` : e164;
}

/** Mostra só os últimos dígitos: "+258 84 *** **67" */
export function maskMzPhone(e164: string): string {
  const m = /^\+258(\d{2})\d{5}(\d{2})$/.exec(e164);
  return m ? `+258 ${m[1]} *** **${m[2]}` : "número oculto";
}
