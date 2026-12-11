// Revisão de anúncios pela linha de comandos, até existir o painel de administração (Fase 7).
// Uso: npm run review -- <id-do-anuncio> publicar|rejeitar "motivo"
import { withDb } from "./db";

async function main() {
  const [id, decision, note] = process.argv.slice(2);
  if (!/^[0-9a-f-]{36}$/i.test(id ?? "") || !["publicar", "rejeitar"].includes(decision ?? "")) {
    console.error('Uso: npm run review -- <id> publicar|rejeitar "motivo"');
    process.exit(1);
  }
  if (decision === "rejeitar" && !note) { console.error("Indique o motivo da rejeição."); process.exit(1); }
  try {
    await withDb(async (client) => {
      const status = decision === "publicar" ? "published" : "rejected";
      const r = await client.query(
        `UPDATE listings SET status = $2::listing_status, review_note = $3, published_at = CASE WHEN $2::text = 'published' THEN now() ELSE published_at END
         WHERE id = $1 AND status = 'pending_review' RETURNING id`, [id, status, note ?? null]);
      if (r.rows.length !== 1) throw new Error("Anúncio não encontrado ou já revisto.");
      await client.query(
        `INSERT INTO audit_logs (actor_user_id, action, entity_type, entity_id, metadata) VALUES (NULL, $1, 'listing', $2, $3)`,
        [`listing.${status}`, id, JSON.stringify({ via: "cli", note: note ?? null })]);
      console.log(`Anúncio ${id}: ${status}.`);
    }, { transaction: true });
  } catch (e) {
    console.error((e as Error).message);
    process.exitCode = 1;
  }
}
main();
