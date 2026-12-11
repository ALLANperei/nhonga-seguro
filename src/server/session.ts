import "server-only";
import { cookies } from "next/headers";
import { and, eq, gt, isNull, ne } from "drizzle-orm";
import { cache } from "react";
import { db, schema } from "@/db";
import { randomToken, sha256 } from "@/lib/crypto";
import { clientIp, userAgent } from "./request";

const PROD = process.env.NODE_ENV === "production";
// Em produção o prefixo __Host- obriga a Secure, Path=/ e sem Domain.
export const SESSION_COOKIE = PROD ? "__Host-nhonga_session" : "nhonga_session";
const TTL_DAYS = 30;
const IDLE_DAYS = 7;

export async function createSession(userId: string) {
  const token = randomToken(32);
  const expiresAt = new Date(Date.now() + TTL_DAYS * 86_400_000);
  await db.insert(schema.sessions).values({
    userId, tokenHash: sha256(token), expiresAt, ip: await clientIp(), userAgent: await userAgent(),
  });
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true, secure: PROD, sameSite: "lax", path: "/", expires: expiresAt,
  });
}

export type CurrentUser = {
  sessionId: string; id: string; phone: string; displayName: string;
  username: string | null; status: "pending_verification" | "active" | "suspended"; createdAt: Date;
};

/** Utilizador da sessão atual, ou null. Verifica expiração, revogação, inatividade e conta suspensa. */
export const currentUser = cache(async (): Promise<CurrentUser | null> => {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token || token.length > 100) return null;
  const [row] = await db.select({
    sessionId: schema.sessions.id, lastSeenAt: schema.sessions.lastSeenAt,
    id: schema.users.id, phone: schema.users.phone, displayName: schema.users.displayName,
    username: schema.users.username, status: schema.users.status, createdAt: schema.users.createdAt,
  }).from(schema.sessions).innerJoin(schema.users, eq(schema.users.id, schema.sessions.userId))
    .where(and(eq(schema.sessions.tokenHash, sha256(token)), isNull(schema.sessions.revokedAt), gt(schema.sessions.expiresAt, new Date())))
    .limit(1);
  if (!row || row.status !== "active") return null;
  if (Date.now() - row.lastSeenAt.getTime() > IDLE_DAYS * 86_400_000) return null;
  if (Date.now() - row.lastSeenAt.getTime() > 5 * 60_000) {
    await db.update(schema.sessions).set({ lastSeenAt: new Date() }).where(eq(schema.sessions.id, row.sessionId));
  }
  const { lastSeenAt: _ignored, ...user } = row;
  void _ignored;
  return user;
});

export async function destroyCurrentSession() {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) await db.update(schema.sessions).set({ revokedAt: new Date() }).where(eq(schema.sessions.tokenHash, sha256(token)));
  jar.delete(SESSION_COOKIE);
}

export async function revokeOtherSessions(userId: string, keepSessionId: string) {
  await db.update(schema.sessions).set({ revokedAt: new Date() })
    .where(and(eq(schema.sessions.userId, userId), ne(schema.sessions.id, keepSessionId), isNull(schema.sessions.revokedAt)));
}

export async function revokeAllSessions(userId: string) {
  await db.update(schema.sessions).set({ revokedAt: new Date() })
    .where(and(eq(schema.sessions.userId, userId), isNull(schema.sessions.revokedAt)));
}
