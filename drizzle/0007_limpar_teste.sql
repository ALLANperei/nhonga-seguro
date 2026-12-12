-- Limpeza única: apaga o anúncio de teste "teste vender produto" e a Nhonga de teste ligada a ele
-- (NHONGA-2026-000001, nunca paga). Não toca em mais nada. Noutras bases de dados não faz nada.
DO $$
DECLARE
  lid uuid := 'ea9f5732-2b63-4864-a303-fbb68e960713';
  tids uuid[];
BEGIN
  SELECT coalesce(array_agg(id), '{}') INTO tids FROM transactions
   WHERE listing_id = lid AND status IN ('invitation_pending','negotiation','awaiting_payment','cancelled');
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
  IF NOT EXISTS (SELECT 1 FROM transactions WHERE listing_id = lid) THEN
    DELETE FROM listings WHERE id = lid;
  END IF;
END $$;
