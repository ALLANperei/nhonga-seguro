"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { and, eq, isNotNull } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { parseMznToCents } from "@/lib/money";
import { ADMIN_ONLY } from "@/lib/roles";
import { currentUser } from "./session";
import { audit } from "./audit";
import { clientIp } from "./request";
import { hit } from "./throttle";
import { type FormState, str } from "./forms";
import { notify } from "./tx";

const reqSchema = z.object({
  title: z.string().trim().min(8, "Título muito curto (mínimo 8 caracteres).").max(120),
  description: z.string().trim().min(30, "Descreva melhor o que procura (mínimo 30 caracteres).").max(3000),
  categoryId: z.coerce.number().int().positive("Escolha uma categoria."),
});

/** Publicar um pedido de compra ("procuro…"). Fica visível logo; a administração pode removê-lo. */
export async function createRequestAction(_: FormState, fd: FormData): Promise<FormState> {
  const me = await currentUser();
  if (!me) redirect("/entrar?next=/pedidos/novo");
  if (me.isAdmin) return { error: ADMIN_ONLY };
  const values = { title: str(fd, "title", 200), description: str(fd, "description", 3500), categoryId: str(fd, "categoryId", 10), budgetMin: str(fd, "budgetMin", 30), budgetMax: str(fd, "budgetMax", 30) };
  const fieldErrors: Record<string, string> = {};
  const p = reqSchema.safeParse(values);
  if (!p.success) for (const i of p.error.issues) fieldErrors[String(i.path[0])] ??= i.message;
  const min = values.budgetMin ? parseMznToCents(values.budgetMin) : null;
  const max = values.budgetMax ? parseMznToCents(values.budgetMax) : null;
  if (values.budgetMin && !min) fieldErrors.budgetMin = "Valor inválido.";
  if (values.budgetMax && !max) fieldErrors.budgetMax = "Valor inválido.";
  if (min && max && min > max) fieldErrors.budgetMax = "O máximo tem de ser maior que o mínimo.";
  if (Object.keys(fieldErrors).length || !p.success) return { fieldErrors, values };
  const [cat] = await db.select({ id: schema.categories.id }).from(schema.categories)
    .where(and(eq(schema.categories.id, p.data.categoryId), isNotNull(schema.categories.parentId))).limit(1);
  if (!cat) return { fieldErrors: { categoryId: "Categoria inválida." }, values };
  const t = await hit(`preq:create:${me.id}`, { limit: 5, windowSec: 86400, lockSec: 86400 });
  if (!t.allowed) return { error: "Já publicou 5 pedidos hoje. Tente amanhã.", values };
  const [row] = await db.insert(schema.purchaseRequests).values({
    buyerId: me.id, categoryId: cat.id, title: p.data.title, description: p.data.description, budgetMinCents: min, budgetMaxCents: max,
  }).returning({ id: schema.purchaseRequests.id });
  await audit({ actorUserId: me.id, action: "request.created", entityType: "purchase_request", entityId: row.id, ip: await clientIp() });
  revalidatePath("/pedidos");
  redirect(`/pedidos/${row.id}?novo=1`);
}

/** Fechar o próprio pedido (já encontrou) ou, para a administração, remover. */
export async function closeRequestAction(_: FormState, fd: FormData): Promise<FormState> {
  const me = await currentUser();
  if (!me) redirect("/entrar");
  const id = str(fd, "id", 40);
  if (!z.string().uuid().safeParse(id).success) return { error: "Pedido inválido." };
  const [r] = await db.select().from(schema.purchaseRequests).where(eq(schema.purchaseRequests.id, id)).limit(1);
  if (!r || (r.buyerId !== me.id && !me.isAdmin)) return { error: "Pedido não encontrado." };
  const status = me.isAdmin && r.buyerId !== me.id ? "removed" : "closed";
  await db.update(schema.purchaseRequests).set({ status, updatedAt: new Date() }).where(eq(schema.purchaseRequests.id, id));
  if (status === "removed") await notify([r.buyerId], null, `O seu pedido "${r.title}" foi removido pela administração.`);
  await audit({ actorUserId: me.id, action: `request.${status}`, entityType: "purchase_request", entityId: id, ip: await clientIp() });
  revalidatePath("/pedidos"); revalidatePath("/perfil"); revalidatePath(`/pedidos/${id}`);
  return { notice: status === "removed" ? "Pedido removido." : "Pedido fechado." };
}
