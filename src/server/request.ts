import "server-only";
import { headers } from "next/headers";
import { ipFromHeaders } from "@/lib/ip";

/** IP do cliente (ver src/lib/ip.ts: no Render usa o cabeçalho da Cloudflare, que não se falsifica). */
export async function clientIp(): Promise<string> {
  return ipFromHeaders(await headers());
}

export async function userAgent(): Promise<string> {
  return ((await headers()).get("user-agent") ?? "").slice(0, 300);
}
