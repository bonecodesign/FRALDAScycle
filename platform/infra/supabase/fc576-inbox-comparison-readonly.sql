-- FC576: run only through authorized private read-only database access.
-- Output is a short-lived comparison token, not a payment identifier.
-- Never commit, log publicly, or expose the token as a dispatch input.
BEGIN TRANSACTION READ ONLY;
WITH candidate AS (
 SELECT min(payment_id) AS id
 FROM public.asaas_webhook_inbox
 WHERE event_type='PAYMENT_REFUNDED'
   AND received_at >= '2026-12-06T03:00:00Z'::timestamptz
   AND received_at < '2026-12-07T03:00:00Z'::timestamptz
 HAVING count(*)=1 AND count(payment_id)=1
), counts AS (
 SELECT c.id,
   count(*) FILTER (WHERE i.event_type='PAYMENT_REFUNDED')::int AS refunds,
   count(*) FILTER (WHERE i.event_type IN ('PAYMENT_CHARGEBACK_REQUESTED','PAYMENT_CHARGEBACK_DISPUTE','PAYMENT_AWAITING_CHARGEBACK_REVERSAL'))::int AS disputes,
   count(*) FILTER (WHERE i.event_type='PAYMENT_REFUNDED' AND i.status='reconciled' AND i.reconciled_at IS NOT NULL)::int AS reconciled
 FROM candidate c JOIN public.asaas_webhook_inbox i ON i.payment_id=c.id
 WHERE i.received_at >= '2026-12-06T03:00:00Z'::timestamptz
   AND i.received_at < '2026-12-07T03:00:00Z'::timestamptz
 GROUP BY c.id
), proof AS (
 SELECT id, concat('v1:',floor(extract(epoch FROM statement_timestamp()))::bigint,':',
   replace(gen_random_uuid()::text,'-',''),':',refunds,':',disputes,':',reconciled) AS context
 FROM counts
 WHERE refunds=1 AND disputes BETWEEN 0 AND 9999 AND reconciled BETWEEN 0 AND 1
   AND id ~ '^pay_[A-Za-z0-9_-]{1,100}$'
)
SELECT context || ':' || encode(sha256(convert_to('FraldaCycle:FC576:separated:' || context || ':' || id,'UTF8')),'hex') AS comparison_token
FROM proof;
COMMIT;
