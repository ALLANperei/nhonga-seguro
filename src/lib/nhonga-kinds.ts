/** O que se negoceia numa Nhonga (passo 2 do assistente) e as perguntas próprias de cada tipo (passo 4). */
export type Question = { key: string; short: string; label: string; help?: string; type: "text" | "yesno" | "percent"; required?: boolean; placeholder?: string };
export type Kind = { id: string; label: string; desc: string; service: boolean; questions: Question[] };

const SUCESSO: Question = {
  short: "Taxa de sucesso", key: "sucesso", type: "percent", required: true,
  label: "Qual é a taxa de sucesso do seu serviço?",
  help: "Nem todos os serviços resultam a 100%. Em percentagem, indique a taxa de sucesso do seu serviço.",
};

export const KINDS: Kind[] = [
  { id: "conta", service: false, label: "Conta de rede social",
    desc: "Uma conta, página, canal ou nome de utilizador que vai ser transferido para o comprador.",
    questions: [
      { short: "Conta", key: "conta", type: "text", required: true, label: "Qual é a conta?", help: "Escreva o link ou o @ da conta, página ou canal.", placeholder: "Ex.: instagram.com/minhapagina" },
      { short: "E-mail original entregue", key: "emailOriginal", type: "yesno", required: true, label: "O e-mail original da conta vai ser entregue ao comprador?", help: "Sem o e-mail original, o antigo dono pode recuperar a conta." },
      { short: "Seguidores", key: "seguidores", type: "text", label: "Quantos seguidores ou subscritores tem? (opcional)", placeholder: "Ex.: 12 mil" },
    ] },
  { id: "servico_redes", service: true, label: "Serviço de redes sociais",
    desc: "Trabalho numa conta, como recuperação, desbloqueio, verificação ou crescimento. Não é a venda da própria conta.",
    questions: [SUCESSO] },
  { id: "servico", service: true, label: "Outro serviço",
    desc: "Trabalho feito para o comprador, como design, programação ou consultoria, ou qualquer serviço que não caiba nas opções acima.",
    questions: [SUCESSO] },
  { id: "dominio", service: false, label: "Nome de domínio",
    desc: "Só o domínio, como exemplo.co.mz. Não é uma conta nem um serviço de site.",
    questions: [
      { short: "Domínio", key: "dominio", type: "text", required: true, label: "Qual é o domínio?", placeholder: "Ex.: minhaloja.co.mz" },
      { short: "Registado em", key: "registador", type: "text", label: "Onde está registado? (opcional)", placeholder: "Ex.: MozServer, Namecheap…" },
    ] },
  { id: "website", service: false, label: "Website",
    desc: "Um site que já existe e vai ser transferido para o comprador. Fazer ou desenhar um site é um serviço.",
    questions: [
      { short: "Endereço do site", key: "endereco", type: "text", required: true, label: "Qual é o endereço do site?", placeholder: "Ex.: https://minhaloja.co.mz" },
      { short: "Inclui", key: "inclui", type: "text", required: true, label: "O que está incluído?", help: "Domínio, alojamento, conteúdos, contas de e-mail…" },
    ] },
  { id: "promocao", service: true, label: "Promoção paga",
    desc: "Uma publicação ou menção paga numa conta de redes sociais.",
    questions: [
      { short: "Conta da publicação", key: "conta", type: "text", required: true, label: "Em que conta vai ser publicada?", placeholder: "Ex.: @paginadohumor" },
      { short: "Tempo publicado", key: "duracao", type: "text", required: true, label: "Quanto tempo fica publicada?", placeholder: "Ex.: 24 horas no story, para sempre no feed" },
    ] },
  { id: "outro", service: false, label: "Outro item ou ativo",
    desc: "Um item ou ativo a ser transferido. Escolha esta opção só se nenhuma das outras servir.",
    questions: [] },
];
export const kindById = (id: string | null | undefined) => KINDS.find((k) => k.id === id);

/** Passo 5: métodos de pagamento. BIM só com o RIHA ligado. */
export const PAY_METHODS = [
  { id: "mpesa", label: "M-Pesa", desc: "Vodacom" },
  { id: "emola", label: "e-Mola", desc: "Movitel" },
  { id: "mcash", label: "M-Cash", desc: "Tmcel" },
  { id: "bim", label: "BIM", desc: "Conta ou cartão Millennium bim", riha: true },
] as const;
export type PayMethodId = (typeof PAY_METHODS)[number]["id"];

/** Categoria de anúncio → tipo de Nhonga (para pré-escolher quando vem de um anúncio ou pedido). */
export function kindFromCategory(slug: string | null | undefined): string | undefined {
  if (!slug) return undefined;
  if (["instagram", "facebook", "youtube", "tiktok", "marcas-conteudo"].includes(slug)) return "conta";
  if (slug === "gestao-redes") return "servico_redes";
  if (slug === "dominios") return "dominio";
  if (["websites-empresariais", "shopify", "woocommerce", "wordpress", "negocios-digitais"].includes(slug)) return "website";
  if (["desenvolvimento-web", "design-grafico", "branding", "marketing-digital", "seo", "programacao", "criacao-conteudo"].includes(slug)) return "servico";
  return "outro";
}
