"use client";
import { useFormStatus } from "react-dom";
import { Button } from "./ui";

export function SubmitButton({ children, pendingText, variant, className, forcePending }: { children: React.ReactNode; pendingText: string; variant?: "primary" | "secondary" | "ghost"; className?: string; forcePending?: boolean }) {
  const status = useFormStatus();
  const pending = status.pending || !!forcePending;
  // A largura fica igual durante o envio para não haver saltos no layout.
  return (
    <Button type="submit" variant={variant} disabled={pending} aria-busy={pending} className={`w-full ${className ?? ""}`}>
      {pending ? pendingText : children}
    </Button>
  );
}
