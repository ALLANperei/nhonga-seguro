// Cria as categorias iniciais. Pode correr várias vezes sem duplicar.
import { withDb } from "./db";

const tree: [string, string, [string, string][]][] = [
  ["redes-sociais", "Redes sociais", [["instagram", "Páginas de Instagram"], ["facebook", "Páginas de Facebook"], ["youtube", "Canais de YouTube"], ["tiktok", "Projetos TikTok"], ["marcas-conteudo", "Marcas e projetos de conteúdo"]]],
  ["websites-negocios", "Websites e negócios online", [["websites-empresariais", "Websites empresariais"], ["shopify", "Lojas Shopify"], ["woocommerce", "Lojas WooCommerce"], ["wordpress", "Websites WordPress"], ["dominios", "Domínios"], ["negocios-digitais", "Negócios digitais transferíveis"]]],
  ["tecnologia-software", "Tecnologia e software", [["apps-web", "Aplicações web"], ["apps-moveis", "Aplicações móveis"], ["saas", "Projetos SaaS"], ["software", "Software"], ["codigo-fonte", "Código-fonte"], ["sistemas-gestao", "Sistemas de gestão"]]],
  ["servicos-digitais", "Serviços digitais", [["desenvolvimento-web", "Desenvolvimento web"], ["design-grafico", "Design gráfico"], ["branding", "Branding"], ["marketing-digital", "Marketing digital"], ["seo", "SEO"], ["programacao", "Programação"], ["gestao-redes", "Gestão de redes sociais"], ["criacao-conteudo", "Criação de conteúdo"]]],
  ["outros", "Outros ativos digitais", [["outros-ativos", "Outros ativos legalmente transferíveis"]]],
];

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
  });
  console.log("Categorias criadas.");
}
main().catch((e) => { console.error(e); process.exit(1); });
