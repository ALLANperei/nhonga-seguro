/**
 * IP do cliente a partir dos cabeçalhos.
 * No Render há sempre Cloudflare à frente: CF-Connecting-IP / True-Client-IP são postos pela Cloudflare e o cliente
 * não os consegue falsificar. O X-Forwarded-For NÃO é de confiança no Render (o proxy só acrescenta, não limpa).
 */
const IP_RE = /^[0-9a-fA-F:.]{3,64}$/;
export function ipFromHeaders(h: Headers): string {
  if (process.env.TRUST_PROXY === "1") {
    for (const k of ["cf-connecting-ip", "true-client-ip"]) {
      const v = h.get(k)?.trim();
      if (v && IP_RE.test(v)) return v;
    }
    const fwd = h.get("x-forwarded-for")?.split(",")[0]?.trim();
    if (fwd && IP_RE.test(fwd)) return fwd;
  }
  const real = h.get("x-real-ip")?.trim();
  return real && IP_RE.test(real) ? real : "desconhecido";
}
