"use client";
import { useState } from "react";
import { inputCls } from "./ui";

export function PinInput({ id, name, autoComplete, invalid }: { id: string; name: string; autoComplete: "current-password" | "new-password"; invalid?: boolean }) {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <input id={id} name={name} type={show ? "text" : "password"} inputMode="numeric" pattern="\d{6}" maxLength={6}
        autoComplete={autoComplete} required aria-invalid={invalid || undefined} aria-describedby={invalid ? `${id}-erro` : undefined}
        className={`${inputCls} pr-24 text-lg tracking-[0.35em]`} />
      <button type="button" onClick={() => setShow((s) => !s)} aria-pressed={show}
        className="absolute inset-y-1 right-1 min-w-11 rounded-[10px] px-3 text-[13px] font-semibold text-muted hover:text-white">
        {show ? "Ocultar" : "Mostrar"}
      </button>
    </div>
  );
}
