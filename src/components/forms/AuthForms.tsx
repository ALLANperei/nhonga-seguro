"use client";
import { useActionState } from "react";
import Link from "next/link";
import { registerAction, verifyRegisterAction, resendRegisterOtpAction, loginAction, recoverRequestAction, recoverResetAction, logoutOthersAction } from "@/server/auth-actions";
import type { FormState } from "@/server/forms";
import { Alert, Field, inputCls } from "../ui";
import { PinInput } from "../PinInput";
import { SubmitButton } from "../SubmitButton";

const init: FormState = {};

function PhoneInput({ defaultValue, invalid }: { defaultValue?: string; invalid?: boolean }) {
  return (
    <div className="flex h-[50px] items-center overflow-hidden rounded-(--radius-control) border border-line bg-ink-900 focus-within:border-brand-bright focus-within:ring-[3px] focus-within:ring-brand/20">
      <span className="flex h-full items-center border-r border-line px-3.5 font-bold text-muted">+258</span>
      <input id="phone" name="phone" type="tel" inputMode="tel" autoComplete="tel-national" placeholder="84 123 4567" required
        defaultValue={defaultValue} aria-invalid={invalid || undefined} aria-describedby={invalid ? "phone-erro" : undefined}
        className="h-full min-w-0 flex-1 bg-transparent px-3.5 text-base text-white placeholder:text-zinc-500 focus:outline-none" />
    </div>
  );
}

export function RegisterForm() {
  const [s, action] = useActionState(registerAction, init);
  const fe = s.fieldErrors ?? {};
  return (
    <form action={action} className="flex flex-col gap-5" noValidate>
      {s.error && <Alert>{s.error}</Alert>}
      <Field label="Nome" htmlFor="displayName" error={fe.displayName}>
        <input id="displayName" name="displayName" autoComplete="name" maxLength={80} required defaultValue={s.values?.displayName}
          aria-invalid={!!fe.displayName || undefined} className={inputCls} />
      </Field>
      <Field label="Número de telemóvel" htmlFor="phone" error={fe.phone} hint="Vamos enviar um código por SMS para confirmar.">
        <PhoneInput defaultValue={s.values?.phone} invalid={!!fe.phone} />
      </Field>
      <Field label="Crie o seu PIN Nhonga (6 dígitos)" htmlFor="pin" error={fe.pin} hint="Não use o PIN do M-Pesa, e-Mola ou M-Cash.">
        <PinInput id="pin" name="pin" autoComplete="new-password" invalid={!!fe.pin} />
      </Field>
      <Field label="Repita o PIN" htmlFor="pinConfirm" error={fe.pinConfirm}>
        <PinInput id="pinConfirm" name="pinConfirm" autoComplete="new-password" invalid={!!fe.pinConfirm} />
      </Field>
      <div className="flex flex-col gap-1">
        <label className="flex items-start gap-3 text-sm leading-relaxed text-snow">
          <input type="checkbox" name="terms" defaultChecked={s.values?.terms === "on"} className="mt-1 size-4 accent-brand" required />
          <span>Aceito os <Link href="/termos" className="font-semibold">Termos e condições</Link> e a <Link href="/privacidade" className="font-semibold">Política de privacidade</Link>.</span>
        </label>
        {fe.terms && <p className="text-[13px] text-danger" role="alert">{fe.terms}</p>}
      </div>
      <SubmitButton pendingText="A enviar código…">Criar conta</SubmitButton>
      <p className="text-center text-sm text-muted">Já tem conta? <Link href="/entrar" className="font-semibold">Entrar</Link></p>
    </form>
  );
}

function CodeInput() {
  return (
    <input id="code" name="code" inputMode="numeric" autoComplete="one-time-code" pattern="\d{6}" maxLength={6} required
      className={`${inputCls} text-center text-2xl font-bold tracking-[0.5em]`} />
  );
}

export function VerifyForm() {
  const [s, action] = useActionState(verifyRegisterAction, init);
  const [r, resend] = useActionState(resendRegisterOtpAction, init);
  return (
    <div className="flex flex-col gap-4">
      <form action={action} className="flex flex-col gap-5">
        {s.error && <Alert>{s.error}</Alert>}
        <Field label="Código de 6 dígitos" htmlFor="code"><CodeInput /></Field>
        <SubmitButton pendingText="A confirmar…">Confirmar número</SubmitButton>
      </form>
      <form action={resend} className="flex flex-col gap-3">
        {r.error && <Alert>{r.error}</Alert>}
        {r.notice && <Alert kind="info">{r.notice}</Alert>}
        <SubmitButton variant="ghost" pendingText="A enviar…">Enviar novo código</SubmitButton>
      </form>
    </div>
  );
}

export function LoginForm({ next, notice }: { next?: string; notice?: string }) {
  const [s, action] = useActionState(loginAction, init);
  return (
    <form action={action} className="flex flex-col gap-5" noValidate>
      {notice && !s.error && <Alert kind="ok">{notice}</Alert>}
      {s.error && <Alert>{s.error}</Alert>}
      <input type="hidden" name="next" value={next ?? ""} />
      <Field label="Número de telemóvel" htmlFor="phone"><PhoneInput defaultValue={s.values?.phone} /></Field>
      <Field label="PIN Nhonga" htmlFor="pin"><PinInput id="pin" name="pin" autoComplete="current-password" /></Field>
      <div className="-mt-2 text-right"><Link href="/recuperar-pin" className="text-sm font-semibold">Esqueci o PIN</Link></div>
      <SubmitButton pendingText="A entrar…">Entrar</SubmitButton>
      <p className="text-center text-sm text-muted">Ainda não tem conta? <Link href="/registar" className="font-semibold">Criar conta</Link></p>
    </form>
  );
}

export function RecoverRequestForm() {
  const [s, action] = useActionState(recoverRequestAction, init);
  return (
    <form action={action} className="flex flex-col gap-5" noValidate>
      {s.error && <Alert>{s.error}</Alert>}
      <Field label="Número de telemóvel da conta" htmlFor="phone" error={s.fieldErrors?.phone}>
        <PhoneInput defaultValue={s.values?.phone} invalid={!!s.fieldErrors?.phone} />
      </Field>
      <SubmitButton pendingText="A enviar…">Enviar código</SubmitButton>
    </form>
  );
}

export function RecoverResetForm() {
  const [s, action] = useActionState(recoverResetAction, init);
  const fe = s.fieldErrors ?? {};
  return (
    <form action={action} className="flex flex-col gap-5" noValidate>
      {s.error && <Alert>{s.error}</Alert>}
      <Field label="Código recebido por SMS" htmlFor="code"><CodeInput /></Field>
      <Field label="Novo PIN (6 dígitos)" htmlFor="pin" error={fe.pin}><PinInput id="pin" name="pin" autoComplete="new-password" invalid={!!fe.pin} /></Field>
      <Field label="Repita o novo PIN" htmlFor="pinConfirm" error={fe.pinConfirm}><PinInput id="pinConfirm" name="pinConfirm" autoComplete="new-password" invalid={!!fe.pinConfirm} /></Field>
      <SubmitButton pendingText="A alterar…">Alterar PIN</SubmitButton>
      <p className="text-sm text-muted">Ao alterar o PIN, todas as sessões abertas são terminadas.</p>
    </form>
  );
}

export function LogoutOthersForm() {
  const [s, action] = useActionState(logoutOthersAction, init);
  return (
    <form action={action} className="flex flex-col gap-3">
      {s.notice && <Alert kind="ok">{s.notice}</Alert>}
      <SubmitButton variant="secondary" pendingText="A terminar…">Terminar sessão nos outros dispositivos</SubmitButton>
    </form>
  );
}
