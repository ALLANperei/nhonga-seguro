// Cria as categorias iniciais. Pode correr várias vezes sem duplicar.
import { withDb } from "./db";

const tree: [string, string, [string, string][]][] = [
  ["redes-sociais", "Redes sociais", [["instagram", "Páginas de Instagram"], ["facebook", "Páginas de Facebook"], ["youtube", "Canais de YouTube"], ["tiktok", "Projetos TikTok"], ["marcas-conteudo", "Marcas e projetos de conteúdo"]]],
  ["websites-negocios", "Websites e negócios online", [["websites-empresariais", "Websites empresariais"], ["shopify", "Lojas Shopify"], ["woocommerce", "Lojas WooCommerce"], ["wordpress", "Websites WordPress"], ["dominios", "Domínios"], ["negocios-digitais", "Negócios digitais transferíveis"]]],
  ["tecnologia-software", "Tecnologia e software", [["apps-web", "Aplicações web"], ["apps-moveis", "Aplicações móveis"], ["saas", "Projetos SaaS"], ["software", "Software"], ["codigo-fonte", "Código-fonte"], ["sistemas-gestao", "Sistemas de gestão"]]],
  ["servicos-digitais", "Serviços digitais", [["desenvolvimento-web", "Desenvolvimento web"], ["design-grafico", "Design gráfico"], ["branding", "Branding"], ["marketing-digital", "Marketing digital"], ["seo", "SEO"], ["programacao", "Programação"], ["gestao-redes", "Gestão de redes sociais"], ["criacao-conteudo", "Criação de conteúdo"]]],
  ["outros", "Outros ativos digitais", [["outros-ativos", "Outros ativos legalmente transferíveis"]]],
];

// Descrições das categorias (página /categorias, inspirada no Swapd).
const DESC: Record<string, string> = {
  "redes-sociais": "Compra e venda de páginas, canais e perfis estabelecidos em redes sociais.",
  instagram: "Páginas com seguidores reais, nichos e marcas.",
  facebook: "Páginas e grupos de Facebook com público ativo.",
  youtube: "Canais com subscritores e vídeos, monetizados ou não.",
  tiktok: "Contas e projetos de TikTok com audiência.",
  "marcas-conteudo": "Marcas, newsletters e projetos de conteúdo prontos a continuar.",
  "websites-negocios": "Sites, lojas online e negócios digitais que já funcionam.",
  "websites-empresariais": "Sites institucionais prontos ou feitos por medida.",
  shopify: "Lojas Shopify com produtos, tema e, às vezes, vendas.",
  woocommerce: "Lojas WordPress + WooCommerce.",
  wordpress: "Sites e blogues WordPress.",
  dominios: "Domínios .co.mz, .mz, .com e outros.",
  "negocios-digitais": "Negócios online com receitas, clientes ou processos transferíveis.",
  "tecnologia-software": "Aplicações, software, código-fonte e sistemas.",
  "apps-web": "Aplicações web completas ou em desenvolvimento.",
  "apps-moveis": "Aplicações Android e iOS.",
  saas: "Software por subscrição com clientes ou pronto a lançar.",
  software: "Programas e ferramentas para venda ou licença.",
  "codigo-fonte": "Código-fonte de projetos, scripts e módulos.",
  "sistemas-gestao": "Sistemas de faturação, stock, escolas, clínicas…",
  "servicos-digitais": "Serviços feitos por profissionais: design, programação, marketing e mais.",
  "desenvolvimento-web": "Criação e manutenção de sites e aplicações.",
  "design-grafico": "Logótipos, flyers, artes para redes sociais.",
  branding: "Identidade de marca completa.",
  "marketing-digital": "Anúncios, campanhas e estratégia digital.",
  seo: "Aparecer no Google: otimização e conteúdos.",
  programacao: "Programação por medida, automações e integrações.",
  "gestao-redes": "Gestão mensal de páginas e perfis.",
  "criacao-conteudo": "Vídeos, fotos, textos e edição.",
  outros: "Outros ativos digitais que se podem transferir legalmente.",
  "outros-ativos": "Tudo o que não cabe nas outras categorias (sujeito a revisão).",
};


async function main() {
  await withDb(async (pool) => {
  let order = 0;
  for (const [slug, name, children] of tree) {
    const { rows } = await pool.query(
      `INSERT INTO categories (slug, name, parent_id, sort_order) VALUES ($1, $2, NULL, $3)
       ON CONFLICT (slug) DO UPDATE SET name = EXCLUDED.name RETURNING id`, [slug, name, order++]);
    for (const [cs, cn] of children) {
      await pool.query(
        `INSERT INTO categories (slug, name, parent_id, sort_order) VALUES ($1, $2, $3, $4)
         ON CONFLICT (slug) DO UPDATE SET name = EXCLUDED.name, parent_id = EXCLUDED.parent_id`, [cs, cn, rows[0].id as number, order++]);
    }
  }
    // Números de pagamento iniciais (só se ainda não existirem). Editáveis no painel /admin/configuracao.
    const { rows: d } = await pool.query("SELECT count(*)::int AS n FROM payment_destinations");
    if ((d[0].n as number) === 0) {
      await pool.query(`INSERT INTO payment_destinations (provider, number, holder_name, instructions) VALUES
        ('mpesa', '855808993', '', 'Use "Transferir dinheiro" no menu M-Pesa.'),
        ('emola', '863304061', '', 'Use "Transferir dinheiro" no menu e-Mola.')`);
    }
    await pool.query("INSERT INTO platform_settings (id) VALUES (1) ON CONFLICT DO NOTHING");
    for (const [slug, d] of Object.entries(DESC)) await pool.query("UPDATE categories SET description = $2 WHERE slug = $1", [slug, d]);
  });
  console.log("Categorias e configuração inicial criadas.");
}
main().catch((e) => { console.error(e); process.exit(1); });
