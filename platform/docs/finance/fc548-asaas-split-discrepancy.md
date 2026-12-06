# FC-548 — divergência de configuração do split FC-544 (06/12/2026)

## Evidências externas sanitizadas
- Run 47591679143 / job 145899279571: `created=true, postAttempted=true, stage=readback, code=payment_mismatch`. Uma cobrança sintética FC544 de R$ 100 foi criada; não repetir POST.
- Run 47640026438 / job 146052053909: `created=false, postAttempted=false, stage=readback, code=split_mismatch, splitCount=null`. Identidade da cobrança validada pelo GET completo, inclusive referência, cliente, PIX e valor bruto. GET lean não retornou array de split.
- Run 47663289114 / job 146125471278: `created=false, postAttempted=false, stage=split_inventory, code=split_mismatch, splitCount=0`. Identidade novamente validada e listagem de splits pagos filtrada pelo ID da cobrança retornou vazia. Ausência de evidência de configuração, não prova de causa.
- Consulta READ ONLY ao Supabase existente: inbox contém apenas 1 PAYMENT_REFUNDED e 1 TRANSFER_DONE; nenhum evento de criação ou split disponível. Não alterar receptor nem inventar evidência.
- Em todos os retornos, financialTransitionAllowed=false e paymentConfirmationAllowed=false.

## Documentação verificada
- https://docs.asaas.com/docs/split-em-cobrancas-avulsas — a configuração de split deve constar na consulta lean quando configurada; atualização pode ocorrer na mesma cobrança, antes da liquidação, respeitando condições.
- https://docs.asaas.com/reference/listar-splits-pagos — filtro paymentId.
- https://docs.asaas.com/reference/atualizar-cobranca-existente — regras de alteração e status.
- https://docs.asaas.com/changelog — habilitação obrigatória de split na conta principal desde 03/11/2026; erro invalid_action documentado quando desabilitado. Habilitação relatada pelo titular anteriormente, não inferir causa da divergência.

## Decisão de contenção
Não repetir consultas idênticas ou criar outra cobrança. Não confirmar, liquidar, cancelar ou estornar. Preservar executor GET-only e gates. Próxima opção: autorização expressa para ajustar exclusivamente a configuração de split da cobrança existente (sem novo POST). Antes de qualquer PUT, comprovar ambiente Sandbox, identidade única, status PENDING, R$100 bruto, R$99,01 líquido esperado, destinatário FC530 único e ausência de split conflitante nos retornos completos e resumidos e listagem. Se já houver split correto, não alterar; se houver divergência ou estado inconclusivo, bloquear. Uma única atualização limitada a split fixo de R$91,01, sem mudar valor, vencimento, cliente ou status; depois consultar e comprovar configuração e saldo residual esperado de R$8. Sem nova autorização para confirmação de pagamento, esta permanece bloqueada. Nenhuma arquitetura comercial aprovada, nenhum gate de produção alterado.
