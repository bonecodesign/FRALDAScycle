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

A transferência Sandbox FC-539 foi conciliada como `DONE` por fluxo interno somente de leitura. Os eventos de ciclo de transferência foram cadastrados no webhook após essa transição; portanto, FC-539 não comprova a entrega externa. A FC-542 posteriormente comprovou a entrega de `TRANSFER_DONE`, conforme abaixo.

Não gerar nova transferência automaticamente. Antes de qualquer nova movimentação de teste, exigir confirmação explícita no momento da ação.
## FC-542 — evidência de entrega externa (05/12/2026, BRT)

- PR #451 integrado, CI 5/5. Workflow protegido [47586820240](https://github.com/bonecodesign/FRALDAScycle/actions/runs/47586820240), job 145883673852, sucesso; retorno sanitizado às 00:22:34 UTC de 06/12: `ok=true, created=true, status=PENDING, terminal=false, financialTransitionAllowed=false`.
- Titular confirmou autorização no painel Sandbox. Consulta posterior READ ONLY ao Supabase existente confirmou 1 `TRANSFER_DONE`, 1 evento distinto e 1 correspondência exata do SHA-256 do transfer_id com a prova FC-542. Estorno anterior preservado: 1 `PAYMENT_REFUNDED`, 1 evento distinto, 0 correspondências FC-542.
- Conclusão: criação de R$ 1 fictício e entrega externa do evento terminal correlacionado comprovadas. Não inferir entrega de PENDING, FAILED ou CANCELLED; nenhuma redelivery foi testada nesta etapa. Nenhuma transição financeira comercial autorizada.
- Segunda execução 47586830652 aguardava aprovação na última consulta; não aprovar. Nenhuma criação adicional necessária. Guard de primeira execução/tentativa permanece ativo.
- Não altera gates de ativação, arquitetura de split, escrow ou prontidão comercial. Sem credenciais, identificadores brutos ou dados pessoais nesta evidência.
