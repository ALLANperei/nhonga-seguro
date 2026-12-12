"use server";

import { z } from "zod";
import { db, schema } from "@/db";
import { clientIp } from "./request";
import { hit } from "./throttle";
import { type FormState, str } from "./forms";
import { adminUserIds, notify } from "./tx";

const schemaReq = z.object({
  email: z.string().trim().toLowerCase().email("E-mail inválido.").max(254),
  username: z.string().trim().toLowerCase().max(30).regex(/^[a-z0-9_]*$/, "Só letras minúsculas, números ou _.").optional(),
  contact: z.string().trim().min(6, "Indique um telefone ou outro e-mail para o contactarmos.").max(60),
  details: z.string().trim().min(20, "Explique um pouco mais (mínimo 20 caracteres).").max(2000),
});

/** Pedido de recuperação (quem perdeu o acesso à conta Google). A equipa confirma a identidade e responde. */
export async function recoveryRequestAction(_: FormState, fd: FormData): Promise<FormState> {
  const values = { email: str(fd, "email", 300), username: str(fd, "username", 40).replace(/^@/, ""), contact: str(fd, "contact", 80), details: str(fd, "details", 2500) };
  const parsed = schemaReq.safeParse(values);
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const i of parsed.error.issues) fieldErrors[String(i.path[0])] ??= i.message;
    return { fieldErrors, values };
  }
  const ip = await clientIp();
  const t = await hit(`recovery:ip:${ip}`, { limit: 3, windowSec: 86400, lockSec: 86400 });
  if (!t.allowed) return { error: "Já enviou pedidos hoje. A equipa vai responder.", values };
  await db.insert(schema.recoveryRequests).values({ ...parsed.data, username: parsed.data.username || null, ip });
  await notify(await adminUserIds(), null, `Novo pedido de recuperação de conta: ${parsed.data.email}.`);
  // A mesma resposta exista ou não a conta (não revelar quem tem conta).
  return { notice: "Pedido enviado. A equipa vai confirmar a sua identidade pelo contacto indicado. Nunca lhe pediremos senhas ou códigos." };
}
