"use server";

import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { currentUser } from "./session";
import { audit } from "./audit";
import { clientIp } from "./request";
import { type FormState, str } from "./forms";
import { banIp, unbanIp } from "./ipban";
import { notify } from "./tx";

async function admin() {
  const u = await currentUser();
  if (!u?.isAdmin) throw new Error("Sem permissão");
  return u;
}
const IP = /^[0-9a-fA-F:.]{3,64}$/;

export async function unbanAction(_: FormState, fd: FormData): Promise<FormState> {
  const a = await admin();
  const ip = str(fd, "ip", 64);
  if (!IP.test(ip)) return { error: "IP inválido." };
  await unbanIp(ip);
  await audit({ actorUserId: a.id, action: "ip.unbanned", entityType: "ip", entityId: ip, ip: await clientIp() });
  revalidatePath("/admin/seguranca");
  return { notice: `IP ${ip} desbloqueado.` };
}

export async function banAction(_: FormState, fd: FormData): Promise<FormState> {
  const a = await admin();
  const ip = str(fd, "ip", 64);
  const hours = Number(str(fd, "hours", 5));
  const reason = str(fd, "reason", 200) || "Bloqueio manual";
  if (!IP.test(ip)) return { fieldErrors: { ip: "Escreva um IP válido (ex.: 41.220.10.5)." } };
  if (ip === (await clientIp())) return { fieldErrors: { ip: "Este é o seu próprio IP." } };
  if (![1, 24, 168, 720].includes(hours)) return { error: "Duração inválida." };
  await banIp(ip, `Manual: ${reason}`, a.id, hours);
  await audit({ actorUserId: a.id, action: "ip.banned", entityType: "ip", entityId: ip, metadata: { hours, reason }, ip: await clientIp() });
  revalidatePath("/admin/seguranca");
  return { notice: `IP ${ip} bloqueado.` };
}

export async function closeRecoveryAction(_: FormState, fd: FormData): Promise<FormState> {
  const a = await admin();
  const id = str(fd, "id", 40);
  if (!z.string().uuid().safeParse(id).success) return { error: "Pedido inválido." };
  await db.update(schema.recoveryRequests).set({ status: "done", handledBy: a.id, handledAt: new Date() })
    .where(and(eq(schema.recoveryRequests.id, id), eq(schema.recoveryRequests.status, "open")));
  await audit({ actorUserId: a.id, action: "recovery.closed", entityType: "recovery", entityId: id, ip: await clientIp() });
  revalidatePath("/admin/seguranca");
  return { notice: "Pedido marcado como tratado." };
}

/** Destaque num anúncio (etiqueta "Destaque" e primeiro lugar no marketplace). */
export async function toggleFeaturedAction(_: FormState, fd: FormData): Promise<FormState> {
  const a = await admin();
  const id = str(fd, "listingId", 40);
  if (!z.string().uuid().safeParse(id).success) return { error: "Anúncio inválido." };
  const on = str(fd, "on", 2) === "1";
  await db.update(schema.listings).set({ featured: on, updatedAt: new Date() }).where(eq(schema.listings.id, id));
  await audit({ actorUserId: a.id, action: on ? "listing.featured" : "listing.unfeatured", entityType: "listing", entityId: id, ip: await clientIp() });
  revalidatePath("/admin"); revalidatePath("/marketplace"); revalidatePath(`/anuncios/${id}`);
  return { notice: on ? "Anúncio em destaque." : "Destaque retirado." };
}

/** Etiqueta "Vendedor verificado" no perfil. */
export async function toggleVerifiedAction(_: FormState, fd: FormData): Promise<FormState> {
  const a = await admin();
  const id = str(fd, "userId", 40);
  if (!z.string().uuid().safeParse(id).success) return { error: "Utilizador inválido." };
  const on = str(fd, "on", 2) === "1";
  await db.update(schema.users).set({ verified: on, updatedAt: new Date() }).where(eq(schema.users.id, id));
  await audit({ actorUserId: a.id, action: on ? "user.verified" : "user.unverified", entityType: "user", entityId: id, ip: await clientIp() });
  if (on) await notify([id], null, "A sua conta recebeu a etiqueta \"Vendedor verificado\".");
  revalidatePath("/", "layout");
  return { notice: on ? "Utilizador verificado." : "Verificação retirada." };
}
