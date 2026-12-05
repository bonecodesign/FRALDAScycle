-- FC-540: accept exactly one financial subject per authenticated webhook event.
alter table public.asaas_webhook_inbox
  alter column payment_id drop not null;
alter table public.asaas_webhook_inbox
  add column if not exists transfer_id text;
alter table public.asaas_webhook_inbox
  drop constraint if exists asaas_webhook_inbox_subject_check;
alter table public.asaas_webhook_inbox
  add constraint asaas_webhook_inbox_subject_check
  check (((payment_id is not null)::integer + (transfer_id is not null)::integer) = 1);
