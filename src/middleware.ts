import { NextResponse, type NextRequest } from "next/server";
import { and, eq, gt, isNull } from "drizzle-orm";
import { ipFromHeaders } from "@/lib/ip";
import { bannedUntil, isScannerPath, looksLikeInjection, strike } from "@/server/ipban";
import { db, schema } from "@/db";
import { sha256 } from "@/lib/crypto";
import { adminEmails } from "@/lib/env";

const SESSION_COOKIE = process.env.NODE_ENV === "production" ? "__Host-nhonga_session" : "nhonga_session";
// Nunca bloqueados: verificação de saúde do Render e webhook do RIHA (tem assinatura própria).
const EXEMPT = ["/api/saude", "/api/pagamentos/riha"];

async function isAdminSession(req: NextRequest) {
  const token = req.cookies.get(SESSION_COOKIE)?.value;
  if (!token) return false;
  try {
    const [row] = await db.select({ email: schema.users.email, sub: schema.users.googleSub }).from(schema.sessions)
      .innerJoin(schema.users, eq(schema.users.id, schema.sessions.userId))
      .where(and(eq(schema.sessions.tokenHash, sha256(token)), isNull(schema.sessions.revokedAt), gt(schema.sessions.expiresAt, new Date()))).limit(1);
    return !!(row?.sub && row.email && adminEmails().includes(row.email.toLowerCase()));
  } catch { return false; }
}

function blockedPage(until: number) {
  const mins = Math.max(1, Math.ceil((until - Date.now()) / 60000));
  const when = mins < 90 ? `${mins} minutos` : mins < 2880 ? `${Math.ceil(mins / 60)} horas` : `${Math.ceil(mins / 1440)} dias`;
  const html = `<!doctype html><html lang="pt-MZ"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Acesso bloqueado · Nhonga Seguro</title>
<style>body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#090909;color:#fff;font-family:system-ui,sans-serif;padding:24px}main{max-width:440px}h1{font-size:26px;margin:0 0 12px}p{color:#cfcfd4;line-height:1.55}b{color:#fff}.k{display:inline-block;width:12px;height:12px;border-radius:50%;background:#c6283d;margin-right:8px}</style></head>
<body><main><h1><span class="k"></span>Acesso bloqueado temporariamente</h1><p>Detetámos atividade suspeita a partir da sua rede e bloqueámos o acesso durante cerca de <b>${when}</b>, para proteger os utilizadores da Nhonga Seguro.</p><p>Se acha que é um engano (por exemplo, partilha a internet com outras pessoas), aguarde e tente mais tarde.</p></main></body></html>`;
  return new NextResponse(html, { status: 403, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "Retry-After": String(Math.ceil((until - Date.now()) / 1000)) } });
}

// Content-Security-Policy com nonce por pedido: só scripts da própria Nhonga correm na página.
export async function middleware(req: NextRequest) {
  const path = req.nextUrl.pathname;
  if (!EXEMPT.includes(path)) {
    const ip = ipFromHeaders(req.headers);
    const until = await bannedUntil(ip);
    if (until && !(await isAdminSession(req))) return blockedPage(until);
    // Robôs à procura de falhas (WordPress, .env, PHP…) e tentativas de injeção no endereço.
    if (isScannerPath(path) || looksLikeInjection(req.nextUrl.pathname + req.nextUrl.search)) {
      await strike(ip, isScannerPath(path) ? `procura de falhas: ${path.slice(0, 60)}` : "tentativa de injeção no endereço", 5);
      return new NextResponse("Não encontrado", { status: 404, headers: { "Cache-Control": "no-store" } });
    }
  }

  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  const dev = process.env.NODE_ENV !== "production";
  const csp = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self'",
    `connect-src 'self'${dev ? " ws:" : ""}`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    ...(dev ? [] : ["upgrade-insecure-requests"]),
  ].join("; ");

  const headers = new Headers(req.headers);
  headers.set("x-nonce", nonce);
  headers.set("Content-Security-Policy", csp);
  const res = NextResponse.next({ request: { headers } });
  res.headers.set("Content-Security-Policy", csp);
  return res;
}

export const config = {
  runtime: "nodejs",
  matcher: [{ source: "/((?!_next/static|_next/image|favicon.ico|icons/).*)", missing: [{ type: "header", key: "next-router-prefetch" }] }],
};
