import { Fragment } from "react";
import { ActionForm, FieldError } from "./ActionForm";
import { inputCls } from "./ui";
import { createReviewAction } from "@/server/review-actions";

/** Estrelas como botões de rádio (funciona sem JavaScript). */
export function ReviewForm({ txId, who }: { txId: string; who: string }) {
  return (
    <ActionForm action={createReviewAction} hidden={{ txId }} submit="Enviar avaliação" pending="A enviar…">
      <fieldset>
        <legend className="mb-2 text-[13px] font-semibold">Como correu com {who}?</legend>
        <div className="flex flex-row-reverse justify-end gap-1 [&>input:checked~label_svg]:fill-[#E3A008] [&>label:hover_svg]:fill-[#E3A008] [&>label:hover~label_svg]:fill-[#E3A008]">
          {[5, 4, 3, 2, 1].map((n) => (
            <Fragment key={n}>
              <input id={`r${n}`} type="radio" name="rating" value={n} className="peer sr-only" />
              <label htmlFor={`r${n}`} className="cursor-pointer p-0.5" title={`${n} estrela${n > 1 ? "s" : ""}`}>
                <svg width="34" height="34" viewBox="0 0 24 24" className="fill-line-strong transition-colors" aria-hidden="true"><path d="M12 2.8l2.8 5.9 6.4.8-4.7 4.4 1.2 6.4L12 17.2l-5.7 3.1 1.2-6.4-4.7-4.4 6.4-.8z" /></svg>
                <span className="sr-only">{n} estrela{n > 1 ? "s" : ""}</span>
              </label>
            </Fragment>
          ))}
        </div>
      </fieldset>
      <FieldError name="rating" />
      <label htmlFor="comment" className="text-[13px] font-semibold">Comentário (opcional, público)</label>
      <textarea id="comment" name="comment" rows={3} maxLength={500} placeholder="Ex.: Entregou rápido e tudo como combinado." className={`${inputCls} h-auto py-3`} />
    </ActionForm>
  );
}
