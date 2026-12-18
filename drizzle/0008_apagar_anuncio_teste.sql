-- Limpeza única: apaga por completo o anúncio de teste "teste teste" (1 500 MT, de @pereiraallan009),
-- as fotos dele, todas as Nhongas ligadas a ele (qualquer estado) com tudo o que lhes pertence
-- (acordos, faturas, pagamentos, transferências, disputas, mensagens, ficheiros, avaliações e notificações).
-- Não toca em mais nada. Noutras bases de dados (sem este anúncio) não faz nada.
DO $$
DECLARE
  lid uuid := 'd3aca4bd-5aad-493b-92f2-c215a3e5186b';
  tids uuid[];
BEGIN
  IF NOT EXISTS (SELECT 1 FROM listings WHERE id = lid) THEN
    RETURN;
  END IF;
  SELECT coalesce(array_agg(id), '{}') INTO tids FROM transactions WHERE listing_id = lid;
  IF array_length(tids, 1) > 0 THEN
    -- Só aqui, para esta limpeza: o histórico normalmente não se pode apagar.
    ALTER TABLE tx_events DISABLE TRIGGER tx_events_append_only;
    ALTER TABLE payouts DISABLE TRIGGER payouts_append_only;
    DELETE FROM reviews WHERE tx_id = ANY(tids);
    DELETE FROM gateway_checkouts WHERE tx_id = ANY(tids);
    DELETE FROM payouts WHERE tx_id = ANY(tids);
    DELETE FROM disputes WHERE tx_id = ANY(tids);
    DELETE FROM payments WHERE tx_id = ANY(tids);
    DELETE FROM tx_events WHERE tx_id = ANY(tids);
    DELETE FROM invoices WHERE tx_id = ANY(tids);
    DELETE FROM agreements WHERE tx_id = ANY(tids);
    DELETE FROM files WHERE tx_id = ANY(tids);
    DELETE FROM notifications WHERE tx_id = ANY(tids);
    DELETE FROM transactions WHERE id = ANY(tids);
    ALTER TABLE tx_events ENABLE TRIGGER tx_events_append_only;
    ALTER TABLE payouts ENABLE TRIGGER payouts_append_only;
  END IF;
  -- Avisos sobre o anúncio (publicado, aprovado, etc.) que não estão ligados a uma Nhonga.
  DELETE FROM notifications WHERE tx_id IS NULL AND text LIKE '%teste teste%';
  -- As fotos do anúncio apagam-se sozinhas (ON DELETE CASCADE).
  DELETE FROM listings WHERE id = lid;
END $$;
