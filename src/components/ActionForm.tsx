"use client";
import { createContext, useActionState, useContext, useEffect, useRef, startTransition } from "react";
import type { FormState } from "@/server/forms";
import { Alert } from "./ui";
import { SubmitButton } from "./SubmitButton";

const Ctx = createContext<FormState>({});

type Props = {
  action: (s: FormState, fd: FormData) => Promise<FormState>;
  hidden?: Record<string, string>;
  submit: React.ReactNode;
  pending: string;
  variant?: "primary" | "secondary" | "ghost";
  children?: React.ReactNode;
  className?: string;
  resetOnSuccess?: boolean;
};

/**
 * Formulário ligado a uma Server Action. Envia por onSubmit (sem o reset automático do React),
 * para que o que a pessoa escreveu não se perca quando há um erro.
 */
export function ActionForm({ action, hidden, submit, pending, variant, children, className, resetOnSuccess }: Props) {
  const [state, formAction, isPending] = useActionState(action, {} as FormState);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (resetOnSuccess && state.notice !== undefined && !state.error) ref.current?.reset();
  }, [state, resetOnSuccess]);
  return (
    <Ctx.Provider value={state}>
      <form ref={ref} className={`flex flex-col gap-4 ${className ?? ""}`} noValidate aria-busy={isPending}
        onSubmit={(e) => {
          e.preventDefault();
          if (isPending) return;
          const fd = new FormData(e.currentTarget);
          startTransition(() => formAction(fd));
        }}>
        {hidden && Object.entries(hidden).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
        {state.error && <Alert>{state.error}</Alert>}
        {!state.error && state.fieldErrors && Object.keys(state.fieldErrors).length > 0 && <Alert>Corrija os campos assinalados.</Alert>}
        {state.notice ? <Alert kind="ok">{state.notice}</Alert> : null}
        {children}
        <SubmitButton variant={variant} pendingText={pending} forcePending={isPending}>{submit}</SubmitButton>
      </form>
    </Ctx.Provider>
  );
}

export function FieldError({ name }: { name: string }) {
  const e = useContext(Ctx).fieldErrors?.[name];
  return e ? <p id={`${name}-erro`} role="alert" className="text-[13px] text-danger">{e}</p> : null;
}
