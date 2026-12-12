import { strike } from "@/server/ipban";
import { NextResponse, type NextRequest } from "next/server";
import { unsign } from "@/lib/crypto";
import { env } from "@/lib/env";
import { exchangeCode } from "@/server/google";
import { upsertGoogleUser } from "@/server/users";
import { createSession } from "@/server/session";
import { audit, securityEvent } from "@/server/audit";
import { clientIp } from "@/server/request";

type Flow = { state: string; nonce: string; verifier: string; next: string; exp: number };

export async function GET(req: NextRequest) {
  const base = env().APP_URL;
  const fail = (why: string) => {
    const r = NextResponse.redirect(new URL(`/entrar?erro=${why}`, base));
    r.cookies.delete({ name: "nhonga_oauth", path: "/api/auth/google" });
    return r;
  };
  const flow = unsign<Flow>(req.cookies.get("nhonga_oauth")?.value);
  const code = req.nextUrl.searchParams.get("code");
  const state = req.nextUrl.searchParams.get("state");
  if (!flow || flow.exp < Date.now() || !code || !state || state !== flow.state) return fail("sessao");
  try {
    const profile = await exchangeCode(code, flow.verifier, flow.nonce);
    const user = await upsertGoogleUser(profile);
    if (user.status === "suspended") return fail("suspensa");
    await createSession(user.id);
    await audit({ actorUserId: user.id, action: user.created ? "user.registered_google" : "user.login_google", entityType: "user", entityId: user.id, ip: await clientIp() });
    const r = NextResponse.redirect(new URL(user.created ? "/perfil?bemvindo=1" : flow.next, base));
    r.cookies.delete({ name: "nhonga_oauth", path: "/api/auth/google" });
    return r;
  } catch (e) {
    await securityEvent("google_login_failed", { ip: await clientIp(), details: { message: (e as Error).message.slice(0, 200) } });
    await strike(await clientIp(), "entrada Google inválida", 2);
    return fail("google");
  }
}
