import { deleteListingAction } from "@/server/listing-actions";
import { ActionForm } from "@/components/ActionForm";

/** Apagar um anúncio: abre um pequeno painel e pede confirmação com uma caixa (sem janelas do navegador). */
export function DeleteListingForm({ listingId, compact, admin }: { listingId: string; compact?: boolean; admin?: boolean }) {
  return (
    <details className={`group rounded-xl border border-danger/25 bg-danger/5 ${compact ? "px-3 py-2" : "p-4"}`}>
      <summary className="cursor-pointer list-none text-sm font-semibold text-danger marker:hidden">
        🗑 Apagar anúncio
      </summary>
      <ActionForm action={deleteListingAction} hidden={{ listingId }} submit="Apagar definitivamente" pending="A apagar…" variant="ghost" className="mt-3">
        <p className="text-sm text-snow">
          {admin ? "O anúncio sai do marketplace e o vendedor é avisado." : "O anúncio e as fotos são apagados e saem do marketplace."} Não dá para desfazer.
          As Nhongas já terminadas continuam guardadas.
        </p>
        <label className="flex items-start gap-2 text-sm text-white">
          <input type="checkbox" name="confirm" className="mt-1 h-4 w-4 accent-[#C6283D]" />
          <span>Confirmo que quero apagar este anúncio</span>
        </label>
      </ActionForm>
    </details>
  );
}
