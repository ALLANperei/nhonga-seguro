// Regras puras (sem base de dados), testadas em tests/unit.test.ts.

export type Payer = "seller" | "buyer" | "split";
export type TxStatus =
  | "invitation_pending" | "negotiation" | "awaiting_payment" | "payment_under_review" | "execution"
  | "delivery_submitted" | "release_pending" | "completed" | "refund_pending" | "refunded" | "dispute_open" | "cancelled";

/** Valores da fatura, sempre em centavos inteiros. */
export function computeInvoice(amountCents: number, bps: number, payer: Payer) {
  if (!Number.isSafeInteger(amountCents) || amountCents <= 0) throw new Error("Valor inválido");
  if (!Number.isInteger(bps) || bps < 0 || bps > 5000) throw new Error("Comissão inválida");
  const commission = Math.round((amountCents * bps) / 10_000);
  if (payer === "seller") return { totalCents: amountCents, commissionCents: commission, sellerReceivesCents: amountCents - commission };
  if (payer === "buyer") return { totalCents: amountCents + commission, commissionCents: commission, sellerReceivesCents: amountCents };
  const buyerPart = Math.floor(commission / 2);
  return { totalCents: amountCents + buyerPart, commissionCents: commission, sellerReceivesCents: amountCents - (commission - buyerPart) };
}

export const STATUS_LABEL: Record<TxStatus, string> = {
  invitation_pending: "Convite pendente", negotiation: "Em negociação", awaiting_payment: "Aguardando pagamento",
  payment_under_review: "Pagamento em verificação", execution: "Pagamento confirmado · em execução",
  delivery_submitted: "Entrega submetida", release_pending: "A libertar pagamento ao vendedor", completed: "Concluída",
  refund_pending: "Reembolso em processamento", refunded: "Reembolsada", dispute_open: "Em disputa", cancelled: "Cancelada",
};

export const STATUS_TONE: Record<TxStatus, "pending" | "info" | "ok" | "danger" | "muted"> = {
  invitation_pending: "pending", negotiation: "info", awaiting_payment: "pending", payment_under_review: "info",
  execution: "ok", delivery_submitted: "info", release_pending: "info", completed: "ok",
  refund_pending: "pending", refunded: "muted", dispute_open: "danger", cancelled: "muted",
};

export const PROVIDER_LABEL = { mpesa: "M-Pesa", emola: "e-Mola", mcash: "M-Cash", riha: "RIHA (M-Pesa · e-Mola · BIM)" } as const;

/** Mensagens dos motivos de falha do RIHA, em linguagem simples. */
export const RIHA_FAILURE: Record<string, string> = {
  pin_incorrect: "O PIN foi introduzido errado.",
  insufficient_funds: "Saldo insuficiente na carteira.",
  customer_timeout: "O pedido de PIN expirou sem resposta.",
  customer_cancelled: "O pagamento foi cancelado no telemóvel.",
  card_declined: "O cartão foi recusado.",
  operator_unavailable: "A operadora está indisponível. Tente de novo daqui a pouco.",
  operator_timeout: "A operadora não respondeu a tempo. Tente de novo.",
  operator_no_record: "A operadora não registou o pagamento. Nada foi cobrado.",
};

/** Que estados cada ação aceita. O servidor confirma sempre com UPDATE ... WHERE status = <esperado>. */
export const CAN = {
  propose: ["negotiation"],
  cancelBeforePayment: ["invitation_pending", "negotiation", "awaiting_payment"],
  buyerCancelForRefund: ["execution"],
  dispute: ["execution", "delivery_submitted"],
} satisfies Record<string, TxStatus[]>;

export const DISPUTE_REASONS = [
  "O vendedor não entregou",
  "O produto é diferente do acordo",
  "Entrega incompleta",
  "Informação falsa",
  "O comprador diz que não recebeu",
  "Diferença no pagamento",
  "Outro problema documentado",
] as const;
