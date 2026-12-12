import { redirect } from "next/navigation";
import { currentUser } from "@/server/session";
import { leafCategories } from "@/server/listings";
import { createRequestAction } from "@/server/request-actions";
import { ActionForm, FieldError } from "@/components/ActionForm";
import { AdminOnly } from "@/components/AdminOnly";
import { inputCls } from "@/components/ui";

export const metadata = { title: "Publicar pedido de compra" };
const ta = `${inputCls} h-auto py-3 leading-relaxed`;

export default async function NovoPedido({ searchParams }: { searchParams: Promise<{ titulo?: string }> }) {
  const me = await currentUser();
  if (!me) redirect("/entrar?next=/pedidos/novo");
  if (me.isAdmin) return <AdminOnly />;
  const sp = await searchParams;
  const groups = await leafCategories();
  return (
    <main className="mx-auto flex max-w-2xl flex-col gap-6 px-5 py-10">
      <div>
        <h1 className="text-3xl font-extrabold tracking-tight">Publicar pedido de compra</h1>
        <p className="mt-2 text-muted">Diga o que procura. Os vendedores veem o pedido e propõem-lhe uma Nhonga. Só paga depois de aceitar o acordo, e o dinheiro fica protegido até receber.</p>
      </div>
      <ActionForm action={createRequestAction} submit="PUBLICAR PEDIDO" pending="A publicar…">
        <label htmlFor="title" className="text-[13px] font-semibold">O que procura?</label>
        <input id="title" name="title" maxLength={120} defaultValue={sp.titulo?.slice(0, 120)} placeholder="Ex.: Página de Instagram de culinária com 10 mil seguidores" className={inputCls} />
        <FieldError name="title" />
        <label htmlFor="categoryId" className="text-[13px] font-semibold">Categoria</label>
        <select id="categoryId" name="categoryId" defaultValue="" className={inputCls}>
          <option value="" disabled>Escolha uma categoria</option>
          {groups.map((g) => <optgroup key={g.id} label={g.name}>{g.children.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</optgroup>)}
        </select>
        <FieldError name="categoryId" />
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="flex flex-col gap-2"><label htmlFor="budgetMin" className="text-[13px] font-semibold">Orçamento mínimo (MT, opcional)</label><input id="budgetMin" name="budgetMin" inputMode="decimal" className={inputCls} /><FieldError name="budgetMin" /></div>
          <div className="flex flex-col gap-2"><label htmlFor="budgetMax" className="text-[13px] font-semibold">Orçamento máximo (MT, opcional)</label><input id="budgetMax" name="budgetMax" inputMode="decimal" className={inputCls} /><FieldError name="budgetMax" /></div>
        </div>
        <label htmlFor="description" className="text-[13px] font-semibold">Detalhes</label>
        <textarea id="description" name="description" rows={5} maxLength={3000} placeholder="Requisitos, prazo, o que tem de incluir…" className={ta} />
        <FieldError name="description" />
      </ActionForm>
    </main>
  );
}
