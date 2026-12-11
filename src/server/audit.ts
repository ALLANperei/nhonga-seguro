import "server-only";
import { db, schema } from "@/db";

export async function audit(e: {
  actorUserId?: string | null; action: string; entityType?: string; entityId?: string;
  metadata?: Record<string, unknown>; ip?: string;
}) {
  await db.insert(schema.auditLogs).values({
    actorUserId: e.actorUserId ?? null, action: e.action, entityType: e.entityType,
    entityId: e.entityId, metadata: e.metadata ?? null, ip: e.ip,
  });
}

// Nunca colocar PIN, OTP ou dados de pagamento em `details`.
export async function securityEvent(type: string, data: { userId?: string | null; ip?: string; details?: Record<string, unknown> }) {
  await db.insert(schema.securityEvents).values({
    type, userId: data.userId ?? null, ip: data.ip, details: data.details ?? null,
  });
}
