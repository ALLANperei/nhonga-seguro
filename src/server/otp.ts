import "server-only";
import { and, eq, isNull, gt, desc, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { hmac, randomOtp, safeEqualHex } from "@/lib/crypto";
import { sms } from "./sms";

const TTL_MIN = 5;
const MAX_ATTEMPTS = 5;
type Purpose = "register" | "recover_pin";

const codeHash = (phone: string, purpose: Purpose, code: string) => hmac(`${purpose}:${phone}:${code}`);

export async function issueOtp(phone: string, purpose: Purpose) {
  const code = randomOtp();
  // Invalida códigos anteriores do mesmo número e finalidade.
  await db.update(schema.otpCodes).set({ consumedAt: new Date() })
    .where(and(eq(schema.otpCodes.phone, phone), eq(schema.otpCodes.purpose, purpose), isNull(schema.otpCodes.consumedAt)));
  await db.insert(schema.otpCodes).values({
    phone, purpose, codeHash: codeHash(phone, purpose, code),
    expiresAt: new Date(Date.now() + TTL_MIN * 60_000),
  });
  const what = purpose === "register" ? "confirmar o seu número" : "recuperar o seu PIN";
  await sms().send(phone, `Nhonga Seguro: o seu código para ${what} é ${code}. Válido ${TTL_MIN} min. Não partilhe este código com ninguém.`);
}

export type OtpResult = "ok" | "invalid" | "expired";

/** Verifica e consome o código. Cada tentativa errada conta; ao fim de 5 o código deixa de valer. */
export async function consumeOtp(phone: string, purpose: Purpose, code: string): Promise<OtpResult> {
  if (!/^\d{6}$/.test(code)) return "invalid";
  const [row] = await db.select().from(schema.otpCodes)
    .where(and(eq(schema.otpCodes.phone, phone), eq(schema.otpCodes.purpose, purpose),
      isNull(schema.otpCodes.consumedAt), gt(schema.otpCodes.expiresAt, new Date())))
    .orderBy(desc(schema.otpCodes.createdAt)).limit(1);
  if (!row) return "expired";
  if (row.attempts >= MAX_ATTEMPTS) return "expired";
  if (!safeEqualHex(row.codeHash, codeHash(phone, purpose, code))) {
    await db.update(schema.otpCodes).set({ attempts: sql`${schema.otpCodes.attempts} + 1` }).where(eq(schema.otpCodes.id, row.id));
    return "invalid";
  }
  // Consumo condicional: se dois pedidos chegarem ao mesmo tempo, só um ganha.
  const used = await db.update(schema.otpCodes).set({ consumedAt: new Date() })
    .where(and(eq(schema.otpCodes.id, row.id), isNull(schema.otpCodes.consumedAt))).returning({ id: schema.otpCodes.id });
  return used.length === 1 ? "ok" : "expired";
}
