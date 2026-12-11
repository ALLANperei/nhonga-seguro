import "server-only";
import { createRemoteJWKSet, jwtVerify } from "jose";
import { env } from "@/lib/env";

const JWKS = createRemoteJWKSet(new URL("https://www.googleapis.com/oauth2/v3/certs"));
export const redirectUri = () => `${env().APP_URL}/api/auth/google/callback`;

export function authorizeUrl(p: { state: string; nonce: string; challenge: string }) {
  const u = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  u.search = new URLSearchParams({
    client_id: env().GOOGLE_CLIENT_ID!, redirect_uri: redirectUri(), response_type: "code",
    scope: "openid email profile", state: p.state, nonce: p.nonce,
    code_challenge: p.challenge, code_challenge_method: "S256", prompt: "select_account",
  }).toString();
  return u.toString();
}

export type GoogleProfile = { sub: string; email: string; name: string };

/** Troca o código por tokens e confirma a assinatura, o emissor, o destinatário e o nonce do id_token. */
export async function exchangeCode(code: string, verifier: string, nonce: string): Promise<GoogleProfile> {
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code, code_verifier: verifier, client_id: env().GOOGLE_CLIENT_ID!, client_secret: env().GOOGLE_CLIENT_SECRET!,
      redirect_uri: redirectUri(), grant_type: "authorization_code",
    }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error(`Google recusou o código (${res.status})`);
  const { id_token } = (await res.json()) as { id_token?: string };
  if (!id_token) throw new Error("Resposta do Google sem id_token");
  const { payload } = await jwtVerify(id_token, JWKS, {
    issuer: ["https://accounts.google.com", "accounts.google.com"], audience: env().GOOGLE_CLIENT_ID!,
  });
  if (payload.nonce !== nonce) throw new Error("nonce inválido");
  if (payload.email_verified !== true || typeof payload.email !== "string") throw new Error("E-mail Google não verificado");
  return { sub: String(payload.sub), email: payload.email.toLowerCase(), name: typeof payload.name === "string" ? payload.name : payload.email.split("@")[0] };
}
