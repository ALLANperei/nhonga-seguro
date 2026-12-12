"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { eq, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { currentUser } from "./session";
import { audit } from "./audit";
import { clientIp } from "./request";
import { hit } from "./throttle";
import type { FormState } from "./forms";
import { processAvatar } from "./avatar";

export async function uploadAvatarAction(_: FormState, fd: FormData): Promise<FormState> {
  const me = await currentUser();
  if (!me) redirect("/entrar?next=/conta");
  if (me.isAdmin) return { error: "O perfil da administração usa sempre o símbolo da Nhonga Seguro." };
  const t = await hit(`avatar:${me.id}`, { limit: 20, windowSec: 86400, lockSec: 86400 });
  if (!t.allowed) return { error: "Mudou a foto muitas vezes hoje. Tente amanhã." };
  const img = await processAvatar(fd.get("avatar"));
  if (!img.ok) return { error: img.error };
  await db.update(schema.users).set({ avatar: img.data.toString("base64"), avatarVersion: sql`${schema.users.avatarVersion} + 1`, updatedAt: new Date() })
    .where(eq(schema.users.id, me.id));
  await audit({ actorUserId: me.id, action: "user.avatar_updated", entityType: "user", entityId: me.id, ip: await clientIp() });
  revalidatePath("/", "layout");
  return { notice: "Foto de perfil guardada." };
}

export async function removeAvatarAction(): Promise<FormState> {
  const me = await currentUser();
  if (!me) redirect("/entrar?next=/conta");
  await db.update(schema.users).set({ avatar: null, avatarVersion: 0, updatedAt: new Date() }).where(eq(schema.users.id, me.id));
  await audit({ actorUserId: me.id, action: "user.avatar_removed", entityType: "user", entityId: me.id, ip: await clientIp() });
  revalidatePath("/", "layout");
  redirect("/perfil?foto=removida");
}
