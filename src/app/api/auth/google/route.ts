import { NextResponse, type NextRequest } from "next/server";
import { createHash } from "node:crypto";
import { googleEnabled } from "@/lib/env";
import { randomToken, sign } from "@/lib/crypto";
import { authorizeUrl } from "@/server/google";
import { safeNext } from "@/server/forms";

export async function GET(req: NextRequest) {
  if (!googleEnabled()) return NextResponse.redirect(new URL("/entrar?erro=google", req.url));
  const state = randomToken(24), nonce = randomToken(24), verifier = randomToken(48);
  const challenge = createHash("sha256").update(verifier).digest("base64url");
  const next = safeNext(req.nextUrl.searchParams.get("next"));
  const res = NextResponse.redirect(authorizeUrl({ state, nonce, challenge }));
  res.cookies.set("nhonga_oauth", sign({ state, nonce, verifier, next, exp: Date.now() + 10 * 60_000 }), {
    httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/api/auth/google", maxAge: 600,
  });
  return res;
}
