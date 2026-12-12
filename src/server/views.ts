import "server-only";
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { clientIp } from "./request";

/** Conta uma visualização no máximo uma vez por IP a cada 6 horas (anúncios e pedidos). */
export async function countView(kind: "listing" | "request", id: string, ownerId: string, viewerId: string | null) {
  if (viewerId === ownerId) return;
  try {
    const key = `view:${kind}:${id}:${viewerId ?? await clientIp()}`;
    const res = await db.execute<{ fresh: boolean }>(sql`
      INSERT INTO throttles (key, count, window_start) VALUES (${key}, 1, now())
      ON CONFLICT (key) DO UPDATE SET
        count = CASE WHEN throttles.window_start < now() - interval '6 hours' THEN 1 ELSE throttles.count + 1 END,
        window_start = CASE WHEN throttles.window_start < now() - interval '6 hours' THEN now() ELSE throttles.window_start END
      RETURNING (count = 1) AS fresh`);
    if (!res.rows[0]?.fresh) return;
    if (kind === "listing") await db.execute(sql`update listings set views = views + 1 where id = ${id}`);
    else await db.execute(sql`update purchase_requests set views = views + 1 where id = ${id}`);
  } catch { /* uma visualização a menos não faz mal */ }
}
