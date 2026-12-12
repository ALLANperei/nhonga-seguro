"use server";

import { redirect } from "next/navigation";
import { and, eq, isNotNull, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db, schema } from "@/db";
import { parseMznToCents } from "@/lib/money";
import { currentUser } from "./session";
import { audit } from "./audit";
import { clientIp } from "./request";
import { hit } from "./throttle";
import { type FormState, str } from "./forms";
import { processListingImages } from "./images";
import { notify } from "./tx";
import { ADMIN_ONLY } from "@/lib/roles";

const MAX_PRICE_CENTS = 100_000_000_00; // 100 milhões MT: acima disto, pedir revisão manual

const listingSchema = z.object({
  title: z.string().trim().min(8, "O título precisa de pelo menos 8 caracteres.").max(120, "Máximo 120 caracteres."),
  description: z.string().trim().min(30, "Descreva com pelo menos 30 caracteres.").max(5000, "Máximo 5000 caracteres."),
  categoryId: z.coerce.number().int().positive("Escolha uma categoria."),
  deliveryConditions: z.string().trim().min(10, "Explique como e quando entrega (mín. 10 caracteres).").max(2000),
});

export async function createListingAction(_: FormState, fd: FormData): Promise<FormState> {
  const me = await currentUser();
  if (!me) redirect("/entrar?next=/anuncios/novo");
  if (me.isAdmin) return { error: ADMIN_ONLY };

  const values = {
    title: str(fd, "title", 200), description: str(fd, "description", 6000), categoryId: str(fd, "categoryId", 10),
    price: str(fd, "price", 30), deliveryConditions: str(fd, "deliveryConditions", 2500),
  };
  const fieldErrors: Record<string, string> = {};
  const parsed = listingSchema.safeParse(values);
  if (!parsed.success) for (const i of parsed.error.issues) fieldErrors[String(i.path[0])] ??= i.message;
  const priceCents = parseMznToCents(values.price);
  if (priceCents === null || priceCents < 100) fieldErrors.price = "Indique um preço válido em MT (ex.: 15 000).";
  else if (priceCents > MAX_PRICE_CENTS) fieldErrors.price = "Valor acima do limite. Contacte o apoio.";
  if (parsed.success) {
    // Só categorias finais (com categoria-mãe) aceitam anúncios. O id vem do formulário: confirmar no servidor.
    const [cat] = await db.select({ id: schema.categories.id }).from(schema.categories)
      .where(and(eq(schema.categories.id, parsed.data.categoryId), isNotNull(schema.categories.parentId))).limit(1);
    if (!cat) fieldErrors.categoryId = "Escolha uma categoria válida.";
  }
  const imgs = await processListingImages(fd.getAll("images"));
  if (!imgs.ok) fieldErrors.images = imgs.error;
  if (Object.keys(fieldErrors).length || !parsed.success || priceCents === null || !imgs.ok) return { fieldErrors, values };

  const t = await hit(`listing:create:${me.id}`, { limit: 10, windowSec: 86400, lockSec: 86400 });
  if (!t.allowed) return { error: "Atingiu o limite de anúncios por dia.", values };

  // Campos escolhidos explicitamente: o utilizador não define estado, vendedor nem datas.
  const [row] = await db.insert(schema.listings).values({
    sellerId: me.id, categoryId: parsed.data.categoryId, title: parsed.data.title,
    description: parsed.data.description, priceCents, deliveryConditions: parsed.data.deliveryConditions,
    status: "pending_review",
  }).returning({ id: schema.listings.id });
  if (imgs.images.length) {
    await db.insert(schema.listingImages).values(imgs.images.map((im, position) => ({
      listingId: row.id, position, width: im.width, height: im.height, size: im.data.length, data: im.data.toString("base64"),
    })));
  }
  await audit({ actorUserId: me.id, action: "listing.created", entityType: "listing", entityId: row.id, ip: await clientIp() });
  redirect(`/anuncios/${row.id}?novo=1`);
}

/**
 * Apaga um anúncio. Pode apagar: o próprio vendedor ou um administrador.
 * - Se houver uma Nhonga em curso ligada ao anúncio, não apaga (a sala precisa dele até terminar).
 * - As Nhongas já terminadas guardam a sua própria cópia do título e do acordo; só perdem a ligação ao anúncio.
 * - As fotos são apagadas com o anúncio.
 */
export async function deleteListingAction(_: FormState, fd: FormData): Promise<FormState> {
  const me = await currentUser();
  if (!me) redirect("/entrar");
  const id = str(fd, "listingId", 40);
  if (!z.string().uuid().safeParse(id).success) return { error: "Anúncio inválido." };
  if (str(fd, "confirm", 5) !== "on") return { error: "Marque a caixa para confirmar que quer apagar." };

  const [l] = await db.select({ sellerId: schema.listings.sellerId, title: schema.listings.title })
    .from(schema.listings).where(eq(schema.listings.id, id)).limit(1);
  // Para quem não é dono nem admin, o anúncio "não existe" (não revelar anúncios de outros).
  if (!l || (l.sellerId !== me.id && !me.isAdmin)) return { error: "Anúncio não encontrado." };

  const FINAL = sql`('completed','refunded','cancelled')`;
  const [{ active }] = (await db.execute(sql`select count(*)::int as active from transactions
    where listing_id = ${id} and status not in ${FINAL}`)).rows as { active: number }[];
  if (active > 0) return { error: "Este anúncio tem uma Nhonga em curso. Termine ou cancele a Nhonga antes de apagar o anúncio." };

  await db.execute(sql`update transactions set listing_id = null, updated_at = now()
    where listing_id = ${id} and status in ${FINAL}`);
  // Só apaga se, entretanto, não tiver começado nenhuma Nhonga nova com este anúncio.
  const del = await db.execute(sql`delete from listings where id = ${id}
    and not exists (select 1 from transactions where listing_id = ${id}) returning id`);
  if (del.rows.length !== 1) return { error: "Alguém acabou de iniciar uma Nhonga com este anúncio. Tente de novo mais tarde." };

  const byAdmin = l.sellerId !== me.id;
  await audit({ actorUserId: me.id, action: byAdmin ? "listing.deleted_by_admin" : "listing.deleted", entityType: "listing", entityId: id,
    metadata: { title: l.title }, ip: await clientIp() });
  if (byAdmin) {
    await notify([l.sellerId], null, `O seu anúncio "${l.title}" foi removido pela administração.`);
  }
  revalidatePath("/marketplace"); revalidatePath("/perfil"); revalidatePath("/admin"); revalidatePath("/");
  redirect(byAdmin ? "/admin?apagado=1" : "/perfil?apagado=1");
}
