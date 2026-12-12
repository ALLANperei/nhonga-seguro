import { and, eq, gt, sql } from "drizzle-orm";
import { db, schema } from "@/db";

/**
 * Bloqueio automático de IP.
 * Cada sinal de ataque soma pontos ao IP (janela de 10 min). Ao chegar a 10 pontos, o IP é bloqueado:
 * 1.º bloqueio 1 h, 2.º 24 h, a partir do 3.º 7 dias. Os bloqueios são temporários porque em Moçambique
 * muitas pessoas partilham o mesmo IP da operadora. A administração vê e desbloqueia em /admin/seguranca.
 */
export const STRIKE_LIMIT = 10;
const WINDOW_SEC = 600;
const DURATION_H = [0, 1, 24, 24 * 7];

const g = globalThis as unknown as { __nhongaBans?: { at: number; map: Map<string, number> } };

async function bans(): Promise<Map<string, number>> {
  const c = g.__nhongaBans;
  if (c && Date.now() - c.at < 15_000) return c.map;
  const rows = await db.select({ ip: schema.ipBans.ip, until: schema.ipBans.until }).from(schema.ipBans).where(gt(schema.ipBans.until, new Date()));
  const map = new Map(rows.map((r) => [r.ip, r.until.getTime()]));
  g.__nhongaBans = { at: Date.now(), map };
  return map;
}
export const forgetBanCache = () => { g.__nhongaBans = undefined; };

export async function bannedUntil(ip: string): Promise<number | null> {
  if (!ip || ip === "desconhecido") return null;
  try {
    const until = (await bans()).get(ip);
    return until && until > Date.now() ? until : null;
  } catch { return null; } // sem base de dados não bloqueamos ninguém
}

export async function banIp(ip: string, reason: string, by: string | null = null, hours?: number) {
  const [prev] = await db.select().from(schema.ipBans).where(eq(schema.ipBans.ip, ip)).limit(1);
  const recent = prev && prev.updatedAt.getTime() > Date.now() - 7 * 86400_000;
  const level = recent ? Math.min(prev.level + 1, 3) : 1;
  const until = new Date(Date.now() + (hours ?? DURATION_H[level]) * 3600_000);
  await db.insert(schema.ipBans).values({ ip, reason: reason.slice(0, 300), level, until, createdBy: by })
    .onConflictDoUpdate({ target: schema.ipBans.ip, set: { reason: reason.slice(0, 300), level, until, createdBy: by, updatedAt: new Date() } });
  await db.insert(schema.securityEvents).values({ type: "ip_banned", ip, userId: by, details: { reason, level, until: until.toISOString() } });
  forgetBanCache();
  return until;
}

export async function unbanIp(ip: string) {
  await db.update(schema.ipBans).set({ until: new Date(), updatedAt: new Date() }).where(and(eq(schema.ipBans.ip, ip), gt(schema.ipBans.until, new Date())));
  await db.delete(schema.throttles).where(eq(schema.throttles.key, `strike:${ip}`));
  forgetBanCache();
}

/** Soma pontos a um IP por um sinal de ataque. Devolve true se o IP ficou bloqueado. */
const LOOPBACK = new Set(["127.0.0.1", "::1", "::ffff:127.0.0.1", "desconhecido"]);

export async function strike(ip: string, reason: string, points = 1): Promise<boolean> {
  if (!ip || LOOPBACK.has(ip) || points <= 0) return false; // o próprio servidor nunca é bloqueado
  try {
    const res = await db.execute<{ count: number }>(sql`
      INSERT INTO throttles (key, count, window_start) VALUES (${`strike:${ip}`}, ${points}, now())
      ON CONFLICT (key) DO UPDATE SET
        count = CASE WHEN throttles.window_start < now() - make_interval(secs => ${WINDOW_SEC}) THEN ${points} ELSE throttles.count + ${points} END,
        window_start = CASE WHEN throttles.window_start < now() - make_interval(secs => ${WINDOW_SEC}) THEN now() ELSE throttles.window_start END
      RETURNING count`);
    await db.insert(schema.securityEvents).values({ type: "strike", ip, details: { reason, points } });
    if ((res.rows[0]?.count ?? 0) >= STRIKE_LIMIT && !(await bannedUntil(ip))) {
      await banIp(ip, `Automático: ${reason}`);
      await db.delete(schema.throttles).where(eq(schema.throttles.key, `strike:${ip}`));
      return true;
    }
  } catch (e) { console.error("strike", e); }
  return false;
}

/** Caminhos que só robôs de ataque procuram (WordPress, ficheiros secretos, painéis PHP…). */
export function isScannerPath(path: string) {
  const p = path.toLowerCase();
  return /(^|\/)(\.env|\.git|\.aws|\.ssh|\.htaccess|\.ds_store)(\/|$)/.test(p)
    || /\.(php|asp|aspx|jsp|cgi|sql|bak)(\?|$)/.test(p)
    || /^\/(wp-admin|wp-login|wp-content|wp-includes|xmlrpc|phpmyadmin|pma|cgi-bin|vendor\/phpunit|server-status|actuator|boaform)(\/|$|\.)/.test(p);
}
export function looksLikeInjection(s: string) {
  const plus = s.replace(/\+/g, " ");
  const d = (() => { try { return decodeURIComponent(plus); } catch { return plus; } })().toLowerCase();
  return /(\bunion\b.+\bselect\b|\bor\b\s+1=1|'\s*or\s*'|<script|\.\.\/\.\.\/|\/etc\/passwd|\bsleep\(\d|\bdrop\s+table\b)/.test(d);
}
