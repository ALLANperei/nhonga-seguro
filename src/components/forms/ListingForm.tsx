"use client";
import { useActionState, startTransition } from "react";
import { ImagePicker } from "../ImagePicker";
import { createListingAction } from "@/server/listing-actions";
import type { FormState } from "@/server/forms";
import { Alert, Field, inputCls } from "../ui";
import { SubmitButton } from "../SubmitButton";

type Group = { id: number; name: string; children: { id: number; name: string }[] };

export function ListingForm({ groups }: { groups: Group[] }) {
  const [s, action, pending] = useActionState(createListingAction, {} as FormState);
  const fe = s.fieldErrors ?? {}, v = s.values ?? {};
  const err = (k: string) => ({ "aria-invalid": !!fe[k] || undefined, "aria-describedby": fe[k] ? `${k}-erro` : undefined });
  return (
    <form className="flex flex-col gap-6" noValidate
      onSubmit={(e) => { e.preventDefault(); if (pending) return; const fd = new FormData(e.currentTarget); startTransition(() => action(fd)); }}>
      {s.error && <Alert>{s.error}</Alert>}
      <Field label="Título" htmlFor="title" error={fe.title}>
        <input id="title" name="title" maxLength={120} required defaultValue={v.title} className={inputCls} {...err("title")} />
      </Field>
      <ImagePicker error={fe.images} />
      <Field label="Categoria" htmlFor="categoryId" error={fe.categoryId}>
        <select id="categoryId" name="categoryId" required defaultValue={v.categoryId ?? ""} className={inputCls} {...err("categoryId")}>
          <option value="" disabled>Escolha uma categoria</option>
          {groups.map((g) => (
            <optgroup key={g.id} label={g.name}>
              {g.children.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </optgroup>
          ))}
        </select>
      </Field>
      <Field label="Preço (MT)" htmlFor="price" error={fe.price} hint="Ex.: 15 000 ou 15 000,50">
        <input id="price" name="price" inputMode="decimal" required defaultValue={v.price} className={inputCls} {...err("price")} />
      </Field>
      <Field label="Descrição" htmlFor="description" error={fe.description} hint="O que está a vender, números reais, o que inclui e o que não inclui.">
        <textarea id="description" name="description" rows={7} maxLength={5000} required defaultValue={v.description}
          className={`${inputCls} h-auto py-3 leading-relaxed`} {...err("description")} />
      </Field>
      <Field label="Condições de entrega" htmlFor="deliveryConditions" error={fe.deliveryConditions} hint="Como entrega, em quanto tempo e o que o comprador recebe.">
        <textarea id="deliveryConditions" name="deliveryConditions" rows={4} maxLength={2000} required defaultValue={v.deliveryConditions}
          className={`${inputCls} h-auto py-3 leading-relaxed`} {...err("deliveryConditions")} />
      </Field>
      <Alert kind="info">O anúncio é revisto pela equipa antes de ser publicado. A transferência de contas de redes sociais depende das regras de cada plataforma.</Alert>
      <SubmitButton pendingText="A enviar fotos e anúncio…" forcePending={pending}>Enviar para revisão</SubmitButton>
    </form>
  );
}
