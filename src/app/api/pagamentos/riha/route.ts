import { db, schema } from "@/db";
import { rihaEnabled } from "@/lib/env";
import { settleSession, verifySignature } from "@/server/riha";
import { strike } from "@/server/ipban";
import { ipFromHeaders } from "@/lib/ip";

export const dynamic = "force-dynamic";

/** Webhook do RIHA. Só aceita eventos com assinatura válida e recente; o estado real é sempre confirmado por GET ao RIHA. */
export async function POST(req: Request) {
  if (!rihaEnabled()) return new Response("desligado", { status: 404 });
  const raw = await req.text();
  if (raw.length > 64_000) return new Response("grande demais", { status: 413 });
  if (!verifySignature(raw, req.headers.get("riha-signature"))) {
    await strike(ipFromHeaders(req.headers), "webhook RIHA com assinatura falsa", 3);
    return new Response("assinatura inválida", { status: 400 });
  }
  let evt: { id?: string; type?: string; livemode?: boolean; data?: { object?: { id?: string; source?: { checkout_session?: string } } } };
  try { evt = JSON.parse(raw); } catch { return new Response("json inválido", { status: 400 }); }
  if (!evt.id || !evt.type) return new Response("evento inválido", { status: 400 });
  await db.insert(schema.gatewayEvents).values({ id: evt.id.slice(0, 80), type: evt.type.slice(0, 60), livemode: !!evt.livemode }).onConflictDoNothing();

  const obj = evt.data?.object;
  const sessionId = obj?.id?.startsWith("cs_") ? obj.id : obj?.source?.checkout_session;
  if (sessionId && (evt.type.startsWith("checkout.session.") || evt.type.startsWith("payment."))) {
    try {
      await settleSession(sessionId, "webhook");
    } catch (e) {
      console.error("RIHA webhook settle", e);
      return new Response("tentar de novo", { status: 503 }); // o RIHA volta a tentar
    }
  }
  return new Response("ok", { status: 200 });
}
