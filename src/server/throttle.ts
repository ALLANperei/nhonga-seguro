import "server-only";
import { sql, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { strike } from "./ipban";
import { clientIp } from "./request";

export type ThrottleRule = { limit: number; windowSec: number; lockSec: number };

export const RULES = {
  loginPhone: { limit: 5, windowSec: 15 * 60, lockSec: 15 * 60 },
  loginIp: { limit: 30, windowSec: 15 * 60, lockSec: 30 * 60 },
  otpSendPhone: { limit: 3, windowSec: 60 * 60, lockSec: 60 * 60 },
  otpSendIp: { limit: 10, windowSec: 60 * 60, lockSec: 60 * 60 },
  otpVerifyPhone: { limit: 10, windowSec: 60 * 60, lockSec: 60 * 60 },
} satisfies Record<string, ThrottleRule>;

export type ThrottleResult = { allowed: boolean; retryAfterSec: number };

/** Já está bloqueada? Não conta uma tentativa. */
export async function isLocked(key: string): Promise<ThrottleResult> {
  const rows = await db.select({ lockedUntil: schema.throttles.lockedUntil })
    .from(schema.throttles).where(eq(schema.throttles.key, key)).limit(1);
  const until = rows[0]?.lockedUntil;
  if (until && until.getTime() > Date.now()) {
    return { allowed: false, retryAfterSec: Math.ceil((until.getTime() - Date.now()) / 1000) };
  }
  return { allowed: true, retryAfterSec: 0 };
}

/**
 * Conta uma tentativa de forma atómica (uma só instrução SQL, com parâmetros).
 * Ao passar o limite, bloqueia a chave durante lockSec.
 */
export async function hit(key: string, rule: ThrottleRule): Promise<ThrottleResult> {
  const res = await db.execute<{ count: number; locked_until: Date | null }>(sql`
    INSERT INTO throttles (key, count, window_start)
    VALUES (${key}, 1, now())
    ON CONFLICT (key) DO UPDATE SET
      count = CASE WHEN throttles.window_start < now() - make_interval(secs => ${rule.windowSec})
                   THEN 1 ELSE throttles.count + 1 END,
      window_start = CASE WHEN throttles.window_start < now() - make_interval(secs => ${rule.windowSec})
                   THEN now() ELSE throttles.window_start END,
      locked_until = CASE
        WHEN throttles.locked_until IS NOT NULL AND throttles.locked_until > now() THEN throttles.locked_until
        WHEN throttles.window_start >= now() - make_interval(secs => ${rule.windowSec})
             AND throttles.count + 1 > ${rule.limit}
        THEN now() + make_interval(secs => ${rule.lockSec})
        ELSE NULL END
    RETURNING count, locked_until`);
  const row = res.rows[0];
  const until = row?.locked_until ? new Date(row.locked_until) : null;
  if (until && until.getTime() > Date.now()) {
    // Passar limites é sinal de abuso: soma pontos ao IP (bloqueio automático aos 10).
    try { await strike(await clientIp(), `limite ultrapassado: ${key.split(":").slice(0, 2).join(":")}`, 2); } catch { /* fora de um pedido */ }
    return { allowed: false, retryAfterSec: Math.ceil((until.getTime() - Date.now()) / 1000) };
  }
  return { allowed: true, retryAfterSec: 0 };
}

export async function reset(key: string) {
  await db.delete(schema.throttles).where(eq(schema.throttles.key, key));
}

export function minutesText(sec: number) {
  const m = Math.max(1, Math.ceil(sec / 60));
  return m === 1 ? "1 minuto" : `${m} minutos`;
}
