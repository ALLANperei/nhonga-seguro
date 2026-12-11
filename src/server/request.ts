import "server-only";
import { headers } from "next/headers";

/** IP do cliente. Só confia em x-forwarded-for se TRUST_PROXY=1 (atrás de um proxy conhecido). */
export async function clientIp(): Promise<string> {
  const h = await headers();
  if (process.env.TRUST_PROXY === "1") {
    const fwd = h.get("x-forwarded-for")?.split(",")[0]?.trim();
    if (fwd && fwd.length <= 64) return fwd;
  }
  return h.get("x-real-ip")?.slice(0, 64) ?? "desconhecido";
}

export async function userAgent(): Promise<string> {
  return ((await headers()).get("user-agent") ?? "").slice(0, 300);
}
