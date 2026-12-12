"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db, schema } from "@/db";
import { currentUser } from "./session";
import { loadTxById, notify } from "./tx";
import { audit } from "./audit";
import { clientIp } from "./request";
import { type FormState, str } from "./forms";

/** Avaliar a outra parte depois de uma Nhonga concluída (uma vez por pessoa e por Nhonga). */
export async function createReviewAction(_: FormState, fd: FormData): Promise<FormState> {
  const me = await currentUser();
  if (!me) redirect("/entrar");
  const l = await loadTxById(str(fd, "txId", 40), me);
  if (!l || l.role === "admin") return { error: "Só as partes da Nhonga podem avaliar." };
  if (l.tx.status !== "completed") return { error: "Só pode avaliar depois de a Nhonga estar concluída." };
  const rating = z.coerce.number().int().min(1).max(5).safeParse(str(fd, "rating", 2));
  if (!rating.success) return { fieldErrors: { rating: "Escolha de 1 a 5 estrelas." } };
  const comment = str(fd, "comment", 600).trim().slice(0, 500) || null;
  const revieweeId = l.role === "buyer" ? l.tx.sellerId : l.tx.buyerId;
  if (!revieweeId) return { error: "Falta a outra parte." };
  const ins = await db.insert(schema.reviews).values({
    txId: l.tx.id, reviewerId: me.id, revieweeId, role: l.role === "buyer" ? "seller" : "buyer", rating: rating.data, comment,
  }).onConflictDoNothing().returning({ id: schema.reviews.id });
  if (!ins.length) return { error: "Já avaliou esta Nhonga." };
  await notify([revieweeId], l.tx.id, `${me.displayName} deixou-lhe uma avaliação de ${rating.data} estrela${rating.data > 1 ? "s" : ""}.`);
  await audit({ actorUserId: me.id, action: "review.created", entityType: "transaction", entityId: l.tx.id, metadata: { rating: rating.data }, ip: await clientIp() });
  revalidatePath(`/t/${l.tx.ref}`);
  return { notice: "Obrigado! A sua avaliação ajuda a comunidade a negociar com confiança." };
}
