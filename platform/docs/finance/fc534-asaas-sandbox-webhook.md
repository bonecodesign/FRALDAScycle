# FC-534 — receptor de webhook Asaas Sandbox

## Estado homologado

- receptor `asaas-sandbox-webhook` ativo exclusivamente no Supabase existente;
- webhook `FraldaCycle Sandbox Refund` ativo no painel Asaas Sandbox, em API v3 e com entrega não sequencial;
- autenticação por token validado por SHA-256, com limite de corpo e deduplicação por `event_id`;
- evento `PAYMENT_REFUNDED` permanece comprovado ponta a ponta;
- receptor ampliado para `TRANSFER_PENDING`, `TRANSFER_DONE`, `TRANSFER_FAILED` e `TRANSFER_CANCELLED`;
- registros de transferência usam `transfer_id`; registros de estorno continuam usando `payment_id`; a restrição de banco exige exatamente um desses identificadores;
- não cria cobranças, não movimenta saldo e não executa transições financeiras locais (`financialTransitionAllowed: false`);
- não há configuração, credencial ou operação de produção neste escopo.

## Evidência e limite atual

A transferência Sandbox FC-539 foi conciliada como `DONE` por fluxo interno somente de leitura. Os eventos de ciclo de transferência foram cadastrados no webhook após essa transição; portanto, a entrega externa desses eventos ainda precisa ser observada a partir de um **novo evento Sandbox** ou de uma redelivery suportada pelo Asaas.

Não gerar nova transferência automaticamente. Antes de qualquer nova movimentação de teste, exigir confirmação explícita no momento da ação.