"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { and, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { normalizeMzPhone } from "@/lib/phone";
import { checkPinStrength, hashPin, verifyPin } from "@/lib/pin";
import { sign, unsign } from "@/lib/crypto";
import { hit, isLocked, reset, RULES, minutesText } from "./throttle";
import { issueOtp, consumeOtp } from "./otp";
import { sms } from "./sms";
import { clientIp } from "./request";
import { audit, securityEvent } from "./audit";
import { createSession, currentUser, destroyCurrentSession, revokeAllSessions, revokeOtherSessions } from "./session";
import { type FormState, str, safeNext } from "./forms";
import { phoneLoginEnabled } from "@/lib/env";

const DISABLED: FormState = { error: "A entrada por telefone ainda não está disponível. Use Entrar com Google." };

const PENDING = "nhonga_pending";
type Pending = { phone: string; purpose: "register" | "recover_pin"; exp: number };

async function setPending(p: Omit<Pending, "exp">) {
  (await cookies()).set(PENDING, sign({ ...p, exp: Date.now() + 15 * 60_000 }), {
    httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: 15 * 60,
  });
}
export async function readPending(purpose: Pending["purpose"]): Promise<Pending | null> {
  const p = unsign<Pending>((await cookies()).get(PENDING)?.value);
  return p && p.purpose === purpose && p.exp > Date.now() ? p : null;
}

const TOO_MANY = (s: number) => `Demasiadas tentativas. Tente novamente daqui a ${minutesText(s)}.`;

// ---------- Registo ----------
const registerSchema = z.object({
  displayName: z.string().trim().min(2, "Escreva o seu nome.").max(80, "Nome demasiado longo."),
  terms: z.literal("on", { message: "Tem de aceitar os termos para continuar." }),
});

export async function registerAction(_: FormState, fd: FormData): Promise<FormState> {
  if (!phoneLoginEnabled()) return DISABLED;
  const values = { displayName: str(fd, "displayName", 100), phone: str(fd, "phone", 30), terms: fd.get("terms") === "on" ? "on" : "" };
  const fieldErrors: Record<string, string> = {};
  const parsed = registerSchema.safeParse({ displayName: values.displayName, terms: fd.get("terms") });
  if (!parsed.success) for (const i of parsed.error.issues) fieldErrors[String(i.path[0])] = i.message;
  const phone = normalizeMzPhone(values.phone);
  if (!phone) fieldErrors.phone = "Número inválido. Use um número móvel de Moçambique (82–87).";
  const pin = str(fd, "pin", 20), pin2 = str(fd, "pinConfirm", 20);
  const strength = checkPinStrength(pin, phone ?? undefined);
  if (!strength.ok) fieldErrors.pin = strength.reason;
  else if (pin !== pin2) fieldErrors.pinConfirm = "Os PINs não coincidem.";
  if (Object.keys(fieldErrors).length || !phone || !parsed.success) return { fieldErrors, values };

  const ip = await clientIp();
  for (const [k, r] of [[`otp:ip:${ip}`, RULES.otpSendIp], [`otp:phone:${phone}`, RULES.otpSendPhone]] as const) {
    const t = await hit(k, r);
    if (!t.allowed) return { error: TOO_MANY(t.retryAfterSec), values };
  }

  const [existing] = await db.select({ id: schema.users.id, status: schema.users.status })
    .from(schema.users).where(eq(schema.users.phone, phone)).limit(1);
  if (existing && existing.status !== "pending_verification") {
    // Não revelamos que o número já tem conta: avisamos o dono por SMS.
    await sms().send(phone, "Nhonga Seguro: alguém tentou criar uma conta com este número. Já tem conta: use Entrar ou Recuperar PIN. Se não foi você, ignore esta mensagem.");
    await securityEvent("register_existing_phone", { userId: existing.id, ip });
  } else {
    const pinHash = await hashPin(pin);
    if (existing) {
      await db.update(schema.users).set({ pinHash, displayName: parsed.data.displayName, updatedAt: new Date() })
        .where(eq(schema.users.id, existing.id));
    } else {
      await db.insert(schema.users).values({ phone, pinHash, displayName: parsed.data.displayName });
    }
    await issueOtp(phone, "register");
  }
  await setPending({ phone, purpose: "register" });
  redirect("/verificar");
}

export async function verifyRegisterAction(_: FormState, fd: FormData): Promise<FormState> {
  if (!phoneLoginEnabled()) return DISABLED;
  const p = await readPending("register");
  if (!p) return { error: "A verificação expirou. Comece o registo outra vez." };
  const t = await hit(`otpv:${p.phone}`, RULES.otpVerifyPhone);
  if (!t.allowed) return { error: TOO_MANY(t.retryAfterSec) };
  const result = await consumeOtp(p.phone, "register", str(fd, "code", 10).replace(/\s/g, ""));
  if (result === "expired") return { error: "O código expirou ou já foi usado. Peça um novo código." };
  if (result === "invalid") return { error: "Código incorreto." };

  const [user] = await db.update(schema.users)
    .set({ status: "active", phoneVerifiedAt: new Date(), updatedAt: new Date() })
    .where(and(eq(schema.users.phone, p.phone), eq(schema.users.status, "pending_verification")))
    .returning({ id: schema.users.id });
  if (!user) return { error: "Não foi possível concluir o registo. Tente entrar ou recuperar o PIN." };
  await reset(`otpv:${p.phone}`);
  await audit({ actorUserId: user.id, action: "user.registered", entityType: "user", entityId: user.id, ip: await clientIp() });
  (await cookies()).delete(PENDING);
  await createSession(user.id);
  redirect("/perfil?bemvindo=1");
}

export async function resendRegisterOtpAction(): Promise<FormState> {
  if (!phoneLoginEnabled()) return DISABLED;
  const p = await readPending("register");
  if (!p) return { error: "A verificação expirou. Comece o registo outra vez." };
  const t = await hit(`otp:phone:${p.phone}`, RULES.otpSendPhone);
  if (!t.allowed) return { error: TOO_MANY(t.retryAfterSec) };
  const [u] = await db.select({ status: schema.users.status }).from(schema.users).where(eq(schema.users.phone, p.phone)).limit(1);
  if (u?.status === "pending_verification") await issueOtp(p.phone, "register");
  return { notice: "Se o número estiver correto, vai receber um novo código." };
}

// ---------- Entrar ----------
const GENERIC = "Número ou PIN incorreto.";

export async function loginAction(_: FormState, fd: FormData): Promise<FormState> {
  if (!phoneLoginEnabled()) return DISABLED;
  const values = { phone: str(fd, "phone", 30) };
  const phone = normalizeMzPhone(values.phone);
  const pin = str(fd, "pin", 20);
  if (!phone || !/^\d{6}$/.test(pin)) return { error: GENERIC, values };

  const ip = await clientIp();
  const phoneKey = `login:phone:${phone}`, ipKey = `login:ip:${ip}`;
  for (const k of [phoneKey, ipKey]) {
    const l = await isLocked(k);
    if (!l.allowed) return { error: TOO_MANY(l.retryAfterSec), values };
  }

  const [user] = await db.select({ id: schema.users.id, pinHash: schema.users.pinHash, status: schema.users.status })
    .from(schema.users).where(eq(schema.users.phone, phone)).limit(1);
  const ok = await verifyPin(user?.pinHash ?? null, pin);
  if (!ok || !user) {
    const a = await hit(phoneKey, RULES.loginPhone);
    const b = await hit(ipKey, RULES.loginIp);
    await securityEvent("login_failed", { userId: user?.id, ip });
    if (!a.allowed || !b.allowed) {
      await securityEvent("login_locked", { userId: user?.id, ip });
      return { error: TOO_MANY(Math.max(a.retryAfterSec, b.retryAfterSec)), values };
    }
    return { error: GENERIC, values };
  }
  if (user.status === "pending_verification") return { error: "Confirme primeiro o seu número. Registe-se outra vez para receber um novo código.", values };
  if (user.status === "suspended") return { error: "Esta conta está suspensa. Contacte o apoio.", values };

  await reset(phoneKey);
  await createSession(user.id);
  await audit({ actorUserId: user.id, action: "user.login", entityType: "user", entityId: user.id, ip });
  redirect(safeNext(str(fd, "next", 200)));
}

export async function logoutAction() {
  await destroyCurrentSession();
  redirect("/");
}

/** Termina a sessão em TODOS os dispositivos, incluindo este — sai logo a seguir ao clique. */
export async function logoutAllAction() {
  const me = await currentUser();
  if (!me) redirect("/entrar");
  await revokeAllSessions(me.id);
  await destroyCurrentSession();
  await audit({ actorUserId: me.id, action: "sessions.revoked_all", entityType: "user", entityId: me.id, ip: await clientIp() });
  redirect("/entrar?terminada=1");
}

export async function logoutOthersAction(): Promise<FormState> {
  const me = await currentUser();
  if (!me) redirect("/entrar");
  await revokeOtherSessions(me.id, me.sessionId);
  await audit({ actorUserId: me.id, action: "sessions.revoked_others", entityType: "user", entityId: me.id, ip: await clientIp() });
  return { notice: "Sessões terminadas nos outros dispositivos." };
}

// ---------- Recuperar PIN ----------
export async function recoverRequestAction(_: FormState, fd: FormData): Promise<FormState> {
  if (!phoneLoginEnabled()) return DISABLED;
  const values = { phone: str(fd, "phone", 30) };
  const phone = normalizeMzPhone(values.phone);
  if (!phone) return { fieldErrors: { phone: "Número inválido." }, values };
  const ip = await clientIp();
  for (const [k, r] of [[`otp:ip:${ip}`, RULES.otpSendIp], [`otp:phone:${phone}`, RULES.otpSendPhone]] as const) {
    const t = await hit(k, r);
    if (!t.allowed) return { error: TOO_MANY(t.retryAfterSec), values };
  }
  const [u] = await db.select({ status: schema.users.status }).from(schema.users).where(eq(schema.users.phone, phone)).limit(1);
  if (u?.status === "active") await issueOtp(phone, "recover_pin");
  // Mesma resposta exista ou não a conta.
  await setPending({ phone, purpose: "recover_pin" });
  redirect("/recuperar-pin/novo");
}

export async function recoverResetAction(_: FormState, fd: FormData): Promise<FormState> {
  if (!phoneLoginEnabled()) return DISABLED;
  const p = await readPending("recover_pin");
  if (!p) return { error: "O pedido expirou. Peça um novo código." };
  const pin = str(fd, "pin", 20), pin2 = str(fd, "pinConfirm", 20);
  const strength = checkPinStrength(pin, p.phone);
  if (!strength.ok) return { fieldErrors: { pin: strength.reason } };
  if (pin !== pin2) return { fieldErrors: { pinConfirm: "Os PINs não coincidem." } };

  const t = await hit(`otpv:${p.phone}`, RULES.otpVerifyPhone);
  if (!t.allowed) return { error: TOO_MANY(t.retryAfterSec) };
  const result = await consumeOtp(p.phone, "recover_pin", str(fd, "code", 10).replace(/\s/g, ""));
  if (result !== "ok") return { error: result === "invalid" ? "Código incorreto." : "O código expirou ou já foi usado. Peça um novo código." };

  const [user] = await db.update(schema.users).set({ pinHash: await hashPin(pin), updatedAt: new Date() })
    .where(and(eq(schema.users.phone, p.phone), eq(schema.users.status, "active"))).returning({ id: schema.users.id });
  if (!user) return { error: "Não foi possível alterar o PIN." };
  await revokeAllSessions(user.id);
  const ip = await clientIp();
  await audit({ actorUserId: user.id, action: "user.pin_reset", entityType: "user", entityId: user.id, ip });
  await securityEvent("pin_reset", { userId: user.id, ip });
  await reset(`otpv:${p.phone}`);
  await reset(`login:phone:${p.phone}`);
  await sms().send(p.phone, "Nhonga Seguro: o seu PIN foi alterado e todas as sessões foram terminadas. Se não foi você, contacte o apoio de imediato.");
  (await cookies()).delete(PENDING);
  redirect("/entrar?pin=alterado");
}

// ---------- Perfil ----------
const profileSchema = z.object({
  displayName: z.string().trim().min(2, "Escreva o seu nome.").max(80),
  username: z.string().trim().toLowerCase().regex(/^[a-z0-9_]{3,30}$/, "3 a 30 letras minúsculas, números ou _."),
  bio: z.string().trim().max(300, "No máximo 300 caracteres."),
});

export async function updateProfileAction(_: FormState, fd: FormData): Promise<FormState> {
  const me = await currentUser();
  if (!me) redirect("/entrar");
  const values = { displayName: str(fd, "displayName", 100), username: str(fd, "username", 40), contactPhone: str(fd, "contactPhone", 30), bio: str(fd, "bio", 400) };
  const fieldErrors: Record<string, string> = {};
  const parsed = profileSchema.safeParse(values);
  if (!parsed.success) for (const i of parsed.error.issues) fieldErrors[String(i.path[0])] ??= i.message;
  let contactPhone: string | null = null;
  if (values.contactPhone.trim()) {
    contactPhone = normalizeMzPhone(values.contactPhone);
    if (!contactPhone) fieldErrors.contactPhone = "Número móvel de Moçambique inválido.";
  }
  if (Object.keys(fieldErrors).length || !parsed.success) return { fieldErrors, values };
  const taken = await db.select({ id: schema.users.id }).from(schema.users)
    .where(sql`lower(${schema.users.username}) = ${parsed.data.username} and ${schema.users.id} <> ${me.id}`).limit(1);
  if (taken.length) return { fieldErrors: { username: "Este nome de utilizador já existe." }, values };
  await db.update(schema.users).set({ displayName: parsed.data.displayName, username: parsed.data.username, contactPhone, bio: parsed.data.bio || null, updatedAt: new Date() })
    .where(eq(schema.users.id, me.id));
  await audit({ actorUserId: me.id, action: "user.profile_updated", entityType: "user", entityId: me.id, ip: await clientIp() });
  return { notice: "Perfil guardado.", values: { ...values, username: parsed.data.username } };
}
