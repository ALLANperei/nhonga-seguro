"use client";
import { startTransition, useActionState, useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import { createTxAction } from "@/server/tx-actions";
import type { FormState } from "@/server/forms";
import { KINDS, PAY_METHODS, kindById, type Question } from "@/lib/nhonga-kinds";
import { CounterpartyPicker, type Picked } from "./CounterpartyPicker";
import { inputCls } from "./ui";
import { formatMzn, parseMznToCents } from "@/lib/money";

export type WizardPrefill = {
  listingId?: string; listingTitle?: string;
  role?: "buyer" | "seller"; roleLocked?: boolean;
  counterpart?: Picked | null; counterpartLocked?: boolean;
  title?: string; description?: string; amount?: string; kind?: string; deliveryTerms?: string;
};

const STEPS = ["Outra parte", "Papel", "Título", "Detalhes", "Pagamento", "Valor", "Notas", "Confirmar"];
const ta = `${inputCls} h-auto min-h-56 py-3.5 leading-relaxed`;

/** Iniciar Nhonga em 8 passos, com a mesma estrutura do checkout do Swapd (com as regras e palavras da Nhonga). */
export function NhongaWizard({ me, prefill, commissionBps, payer, riha }: { me: string; prefill: WizardPrefill; commissionBps: number; payer: "seller" | "buyer" | "split"; riha: boolean }) {
  const [s, action, pending] = useActionState(createTxAction, {} as FormState);
  const [cp, setCp] = useState<Picked | null>(prefill.counterpart ?? null);
  const [role, setRole] = useState<"buyer" | "seller" | "">(prefill.role ?? "");
  const [kind, setKind] = useState(prefill.kind ?? "");
  const [title, setTitle] = useState(prefill.title ?? "");
  const [description, setDescription] = useState(prefill.description ?? "");
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [days, setDays] = useState("3");
  const [deliveryTerms, setDeliveryTerms] = useState(prefill.deliveryTerms ?? "");
  const [method, setMethod] = useState("");
  const [amount, setAmount] = useState(prefill.amount ?? "");
  const [notes, setNotes] = useState("");
  const [accept, setAccept] = useState(false);
  const [calc, setCalc] = useState(false);
  const k = kindById(kind);

  // Ecrãs: [passo (1-8), id]. Os passos 2 e 4 têm várias perguntas, uma por ecrã (como no Swapd).
  const screens = useMemo(() => {
    const out: [number, string][] = [[1, "parte"], [2, "papel"], [2, "tipo"], [3, "titulo"], [4, "descricao"]];
    for (const q of k?.questions ?? []) out.push([4, `q:${q.key}`]);
    out.push([4, "prazo"], [5, "pagamento"], [6, "valor"], [7, "notas"], [8, "confirmar"]);
    return out;
  }, [k]);
  const [i, setI] = useState(0);
  const [step, id] = screens[Math.min(i, screens.length - 1)];

  const cents = parseMznToCents(amount) ?? 0;
  const pct = commissionBps / 10000;
  const commission = Math.round(cents * pct);
  const buyerPays = payer === "buyer" ? cents + commission : payer === "split" ? cents + Math.round(commission / 2) : cents;
  const sellerGets = payer === "seller" ? cents - commission : payer === "split" ? cents - Math.round(commission / 2) : cents;
  const mzn = (c: number) => formatMzn(c);

  const valid = (sid: string): boolean => {
    if (sid === "papel") return !!role;
    if (sid === "tipo") return !!k;
    if (sid === "titulo") return title.trim().length >= 5;
    if (sid === "descricao") return description.trim().length >= 10;
    if (sid.startsWith("q:")) {
      const q = k?.questions.find((x) => `q:${x.key}` === sid);
      const v = (answers[q?.key ?? ""] ?? "").trim();
      if (!q) return true;
      if (q.type === "percent" && v) return /^(100|[1-9]?\d)%?$/.test(v);
      return !q.required || !!v;
    }
    if (sid === "prazo") return Number(days) >= 1 && Number(days) <= 90 && deliveryTerms.trim().length >= 10;
    if (sid === "pagamento") return !!method;
    if (sid === "valor") return cents >= 100;
    if (sid === "confirmar") return accept;
    return true;
  };
  const ok = valid(id);
  const next = () => { if (ok && i < screens.length - 1) { setI(i + 1); window.scrollTo({ top: 0, behavior: "smooth" }); } };
  const back = () => { if (i > 0) setI(i - 1); };

  function submit() {
    if (!accept || pending) return;
    const fd = new FormData();
    const put = (key: string, v: string) => fd.set(key, v);
    put("listingId", prefill.listingId ?? ""); put("role", role); put("counterpart", cp ? `@${cp.username}` : "");
    put("title", title); put("description", description); put("kind", kind); put("details", JSON.stringify(answers));
    put("deliveryDays", days); put("deliveryTerms", deliveryTerms); put("paymentMethod", method); put("amount", amount);
    put("specialTerms", notes); put("accept", "on");
    startTransition(() => action(fd));
  }

  // Se o servidor devolver erros, mostrar no passo de confirmação com atalhos para corrigir.
  const errs = Object.entries(s.fieldErrors ?? {});
  const goTo = (field: string) => {
    const map: Record<string, string> = { counterpart: "parte", role: "papel", kind: "tipo", title: "titulo", description: "descricao", deliveryDays: "prazo", deliveryTerms: "prazo", paymentMethod: "pagamento", amount: "valor", specialTerms: "notas", accept: "confirmar" };
    const target = field.startsWith("d_") ? `q:${field.slice(2)}` : map[field];
    const j = screens.findIndex(([, x]) => x === target);
    if (j >= 0) setI(j);
  };

  const Choice = ({ on, onClick, title: t, desc, disabled }: { on: boolean; onClick: () => void; title: string; desc?: string; disabled?: boolean }) => (
    <button type="button" role="radio" aria-checked={on} disabled={disabled} onClick={onClick}
      className={`press flex h-full items-start gap-3 rounded-(--radius-card) border p-5 text-left transition-colors disabled:opacity-40 ${on ? "border-brand-bright bg-burgundy/60" : "border-line bg-ink-900 hover:border-line-strong"}`}>
      <span className="min-w-0 flex-1"><span className="block text-[17px] font-bold text-white">{t}</span>{desc && <span className="mt-1 block text-[15px] leading-relaxed text-muted">{desc}</span>}</span>
      <span className={`mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full border-2 ${on ? "border-brand-bright" : "border-line-strong"}`}>{on && <span className="size-3 rounded-full bg-brand-bright" />}</span>
    </button>
  );
  const Head = ({ t, sub }: { t: string; sub?: ReactNode }) => (
    <div className="flex flex-col gap-2"><h2 className="text-[26px] font-extrabold leading-tight tracking-tight">{t}</h2>{sub && <p className="text-[17px] leading-relaxed text-muted">{sub}</p>}</div>
  );
  const question = (q: Question) => (
    <>
      <Head t={q.label} sub={q.help} />
      {q.type === "yesno" ? (
        <div role="radiogroup" className="grid gap-3 sm:grid-cols-2">
          {[["sim", "Sim"], ["nao", "Não"]].map(([v, l]) => <Choice key={v} on={answers[q.key] === v} onClick={() => setAnswers({ ...answers, [q.key]: v })} title={l} />)}
        </div>
      ) : q.type === "percent" ? (
        <div className="relative"><input autoFocus inputMode="numeric" value={answers[q.key] ?? ""} onChange={(e) => setAnswers({ ...answers, [q.key]: e.target.value.replace(/[^\d]/g, "").slice(0, 3) })} placeholder="Ex.: 95" aria-label={q.label} className={`${inputCls} h-16 pr-14 text-2xl font-bold`} /><span className="absolute right-5 top-1/2 -translate-y-1/2 text-xl font-bold text-muted">%</span></div>
      ) : (
        <textarea autoFocus rows={4} maxLength={300} value={answers[q.key] ?? ""} placeholder={q.placeholder} aria-label={q.label} onChange={(e) => setAnswers({ ...answers, [q.key]: e.target.value })} className={`${inputCls} h-auto min-h-32 py-3.5`} />
      )}
    </>
  );

  return (
    <div className="mx-auto w-full max-w-3xl rounded-[24px] border border-brand/40 bg-ink-900 p-6 shadow-[0_0_0_1px_rgba(198,40,61,0.08)] sm:p-9">
      <div className="mb-3 flex items-center justify-between gap-3 text-[13px]">
        <span className="font-bold uppercase tracking-[0.14em] text-muted">Passo {step} de 8</span>
        <span className="font-bold text-white">{STEPS[step - 1]}</span>
      </div>
      <div className="mb-8 grid grid-cols-8 gap-2" aria-hidden="true">
        {STEPS.map((_, n) => <span key={n} className={`h-1 rounded-full ${n + 1 === step ? "bg-brand-bright" : n + 1 < step ? "bg-brand/50" : "bg-line-strong"}`} />)}
      </div>

      <div className="flex flex-col gap-6">
        {id === "parte" && (
          <>
            <Head t="Iniciar Nhonga" sub="Escolha a outra parte desta transação." />
            {prefill.listingTitle && <p className="rounded-xl border border-line bg-ink-800 px-4 py-3 text-sm text-snow">Anúncio: <b className="text-white">{prefill.listingTitle}</b></p>}
            <CounterpartyPicker me={me} initial={cp} onChange={setCp} locked={prefill.counterpartLocked} />
          </>
        )}
        {id === "papel" && (
          <>
            <Head t="Indique o seu papel nesta transação: Comprador ou Vendedor?" />
            <div role="radiogroup" className="grid gap-3 sm:grid-cols-2">
              <Choice on={role === "seller"} disabled={prefill.roleLocked && role !== "seller"} onClick={() => setRole("seller")} title="Vendedor" desc="Entrega e recebe quando o comprador confirmar." />
              <Choice on={role === "buyer"} disabled={prefill.roleLocked && role !== "buyer"} onClick={() => setRole("buyer")} title="Comprador" desc="O seu pagamento fica guardado pela Nhonga até confirmar que recebeu." />
            </div>
          </>
        )}
        {id === "tipo" && (
          <>
            <Head t="O que está a comprar ou a vender?" sub="Escolha o que o comprador vai receber. Isto define as perguntas desta Nhonga." />
            <div role="radiogroup" className="grid gap-3 sm:grid-cols-2">
              {KINDS.map((x) => <Choice key={x.id} on={kind === x.id} onClick={() => setKind(x.id)} title={x.label} desc={x.desc} />)}
            </div>
          </>
        )}
        {id === "titulo" && (
          <>
            <Head t="Dê um nome a esta Nhonga" sub="É o nome que aparece na sala e nas notificações das duas partes." />
            <input autoFocus maxLength={120} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Ex.: Página de Instagram de culinária" aria-label="Nome da Nhonga" className={`${inputCls} h-16 text-lg`} />
          </>
        )}
        {id === "descricao" && (
          <>
            <Head t={k?.service ? "Descreva o serviço" : "Descreva o que está a vender"} sub={k?.service ? "Explique brevemente a que se refere este serviço." : "Explique brevemente o que o comprador vai receber."} />
            <textarea autoFocus maxLength={3000} value={description} onChange={(e) => setDescription(e.target.value)} aria-label="Descrição" className={ta} />
          </>
        )}
        {id.startsWith("q:") && k && question(k.questions.find((q) => `q:${q.key}` === id)!)}
        {id === "prazo" && (
          <>
            <Head t={k?.service ? "Quanto tempo vai demorar o serviço?" : "Em quanto tempo vai ser entregue?"} sub="Pense bem: a equipa Nhonga pode cancelar a Nhonga se o prazo passar sem entrega." />
            <label className="flex items-center gap-3 text-lg font-semibold">
              <input inputMode="numeric" value={days} onChange={(e) => setDays(e.target.value.replace(/\D/g, "").slice(0, 2))} aria-label="Dias" className={`${inputCls} h-14 w-24 text-center text-xl font-bold`} />
              dia(s) depois de o pagamento ser confirmado
            </label>
            <div className="flex flex-col gap-2">
              <span className="text-[15px] font-semibold">Como vai ser feita a entrega?</span>
              <textarea maxLength={2000} value={deliveryTerms} onChange={(e) => setDeliveryTerms(e.target.value)} placeholder="Ex.: Entrego o e-mail e a senha da conta pela sala, e ajudo a mudar a verificação." aria-label="Como vai ser feita a entrega" className={`${inputCls} h-auto min-h-32 py-3.5`} />
            </div>
          </>
        )}
        {id === "pagamento" && (
          <>
            <Head t="Escolha o método de pagamento." sub={<>Combine o método com a outra parte antes de abrir esta Nhonga. Para saber mais sobre os métodos aceites e as regras, <Link href="/pagamentos" target="_blank" className="font-semibold text-white underline">clique aqui</Link>.</>} />
            <div role="radiogroup" className="grid gap-3 sm:grid-cols-3">
              {PAY_METHODS.filter((m) => !("riha" in m) || riha).map((m) => <Choice key={m.id} on={method === m.id} onClick={() => setMethod(m.id)} title={m.label} desc={m.desc} />)}
            </div>
          </>
        )}
        {id === "valor" && (
          <>
            <Head t="Valor da transação (MT)" sub={<>Indique o valor em meticais. A comissão da Nhonga é de {commissionBps / 100}% e é paga {payer === "seller" ? "pelo vendedor" : payer === "buyer" ? "pelo comprador" : "metade por cada parte"}, sem exceções. Para saber mais, <Link href="/pagamentos" target="_blank" className="font-semibold text-white underline">clique aqui</Link>.</>} />
            <div className="relative">
              <span className="pointer-events-none absolute left-5 top-1/2 -translate-y-1/2 text-2xl font-bold text-muted">MT</span>
              <input autoFocus inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^\d\s.,]/g, ""))} placeholder="0,00" aria-label="Valor em meticais" className={`${inputCls} h-16 pl-16 text-2xl font-bold`} />
            </div>
            <button type="button" onClick={() => setCalc(!calc)} className="mx-auto flex items-center gap-1.5 text-sm font-semibold text-snow hover:text-white">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><rect x="5" y="3" width="14" height="18" rx="2" /><path d="M9 7h6M9 11h.01M12 11h.01M15 11h.01M9 15h.01M12 15h.01M15 15h.01" /></svg>
              Calculadora de comissão
            </button>
            {calc && (
              <div className="flex flex-col gap-2 rounded-xl border border-line bg-ink-800 p-4 text-sm">
                {[["Valor acordado", mzn(cents)], [`Comissão Nhonga (${commissionBps / 100}%)`, mzn(commission)], ["O comprador paga", mzn(buyerPays)], ["O vendedor recebe", mzn(sellerGets)]].map(([a, b], n) => (
                  <div key={a} className={`flex justify-between gap-4 ${n >= 2 ? "font-bold text-white" : "text-snow"}`}><span>{a}</span><span>{b}</span></div>
                ))}
              </div>
            )}
          </>
        )}
        {id === "notas" && (
          <>
            <Head t="Comentários adicionais" sub="Se quiser acrescentar comentários ou condições especiais, escreva-os abaixo. (não obrigatório)" />
            <textarea autoFocus maxLength={2000} value={notes} onChange={(e) => setNotes(e.target.value)} aria-label="Comentários adicionais" className={ta} />
          </>
        )}
        {id === "confirmar" && (
          <>
            <Head t="Aceitar os termos" sub={<>Ao continuar, reconhece e aceita os <Link href="/termos" target="_blank" className="font-semibold text-white underline">Termos e condições</Link> e as <Link href="/seguranca" target="_blank" className="font-semibold text-white underline">Regras de segurança</Link>. Leia também as obrigações de <Link href="/seguranca#comprador" target="_blank" className="font-semibold text-white underline">comprador</Link> ou de <Link href="/seguranca#vendedor" target="_blank" className="font-semibold text-white underline">vendedor</Link>.</>} />
            <dl className="grid gap-2 rounded-xl border border-line bg-ink-800 p-4 text-sm">
              {[["Outra parte", cp ? `@${cp.username}` : "Por convite (link)"], ["O seu papel", role === "buyer" ? "Comprador" : "Vendedor"], ["O que se negoceia", k?.label ?? ""], ["Nome", title],
                ["Prazo", `${days} dia(s)`], ["Pagamento", PAY_METHODS.find((m) => m.id === method)?.label ?? ""], ["Valor", mzn(cents)]].map(([a, b]) => (
                <div key={a} className="flex justify-between gap-4"><dt className="text-muted">{a}</dt><dd className="text-right font-semibold text-white break-words">{b}</dd></div>
              ))}
            </dl>
            {(s.error || errs.length > 0) && (
              <div role="alert" className="flex flex-col gap-1.5 rounded-xl border border-danger/30 bg-danger/10 p-4 text-sm text-danger">
                {s.error && <p>{s.error}</p>}
                {errs.map(([f, m]) => <button key={f} type="button" onClick={() => goTo(f)} className="text-left underline">{m}</button>)}
              </div>
            )}
            <label className="mx-auto flex cursor-pointer items-center gap-3 text-2xl text-white">
              <input type="checkbox" checked={accept} onChange={(e) => setAccept(e.target.checked)} className="h-5 w-5 accent-[#C6283D]" /> Aceito
            </label>
          </>
        )}

        {id === "confirmar" ? (
          <button key="criar" type="button" disabled={!accept || pending} onClick={submit}
            className={`press min-h-16 rounded-(--radius-control) border text-lg font-bold tracking-[0.08em] ${accept ? "border-brand bg-brand text-on-brand hover:bg-brand-bright" : "border-line bg-transparent text-muted"}`}>
            {pending ? "A CRIAR…" : "CRIAR NHONGA"}
          </button>
        ) : (
          <button key={`seguinte-${i}`} type="button" disabled={!ok} onClick={next}
            className={`press min-h-16 rounded-(--radius-control) border text-lg font-bold tracking-[0.08em] ${ok ? "border-brand bg-brand text-on-brand hover:bg-brand-bright" : "border-line bg-transparent text-muted"}`}>
            SEGUINTE
          </button>
        )}
        {i > 0 && <button type="button" onClick={back} className="mx-auto flex items-center gap-1 text-[15px] font-bold tracking-[0.06em] text-snow hover:text-white">‹ VOLTAR</button>}
      </div>

      <nav className="mt-8 flex flex-wrap justify-center gap-x-8 gap-y-2 border-t border-line pt-6 text-[13px] font-semibold uppercase tracking-[0.12em] text-muted">
        <Link href="/termos" target="_blank" className="hover:text-white">Termos</Link>
        <Link href="/seguranca" target="_blank" className="hover:text-white">Regras de segurança</Link>
        <Link href="/#como-funciona" target="_blank" className="hover:text-white">O que é a Nhonga?</Link>
        <Link href="/pagamentos" target="_blank" className="hover:text-white">Comissões</Link>
      </nav>
    </div>
  );
}
