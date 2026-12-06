# Lalamove Sandbox — controle de execução e recuperação de pedido

## Evidências existentes
- Autenticação: run 47584537690, seis testes sintéticos aprovados.
- Catálogo e cotação BH: run 47585683124, doze testes aprovados, LALAGO e CAR.
- PR #455: CI 5/5 aprovada na SHA d9a3ed4e934e5e124d384e253523110f276977c2; sincronização necessária após mudança independente na main (Asaas).
- O módulo de ciclo de pedido permanece exclusivamente preparatório: não possui CLI ou workflow externo. Os telefones 00000000000 são fixtures offline, não devem ser enviados ao fornecedor.

## Condições obrigatórias antes de uma execução autenticada
1. Confirmar no portal/documentação/suporte da Lalamove o ambiente Sandbox e contatos de teste aceitos sem notificações a terceiros; não inventar telefones válidos.
2. Implementar armazenamento persistente restrito e atômico para intenção única: identificador do ensaio, quotationId, Request-ID do POST e estado. Não incluir credenciais ou telefones no journal.
3. Antes de POST /v3/orders, gravar intenção e confirmar que não há outro ensaio pendente. Uma intenção pendente impede nova criação mesmo após reinício, timeout ou perda da resposta.
4. Após resposta, registrar orderId com validação de identidade e consultar GET /v3/orders/{orderId}. Em caso de falha antes de obter orderId, preservar Request-ID e quotationId para localizar no portal/suporte; não repetir POST.
5. Para ensaio de cancelamento, consultar o estado antes de DELETE. Se ASSIGNING_DRIVER, tentar uma única vez; resposta de cancelamento não comprova conclusão. Confirmar status CANCELED via GET. Se estado diferente, resposta ambígua ou falha, manter pendência para resolução manual.
6. Só liberar uma nova intenção após comprovação de terminalidade, ou resolução documentada pelo responsável. Em caso de perda de evidência, manter bloqueio. Testar persistência e recuperação após reinício, falha de gravação e execução concorrente antes de conectar o workflow.
7. Em rodada separada, simular coleta e entrega pelo portal Sandbox, consultar prova de entrega do stop correto, reconciliar eventos duplicados e fora de ordem, e validar o vínculo ao pagamento protegido fictício. Não tratar a simples solicitação de POD como prova.

Referência: https://developers.lalamove.com/ (Phone Validation, Place Order, Order Details, User Cancellation, Webhook).

## Limites
Não autoriza operação real, ativação, recarga, contratação, uso de contatos pessoais, alteração Asaas/Supabase, nem criação de pedido externo. Nenhum gate formal é promovido. Este documento é um protocolo de preparação; o journal durável e a execução externa ainda não foram implementados.
