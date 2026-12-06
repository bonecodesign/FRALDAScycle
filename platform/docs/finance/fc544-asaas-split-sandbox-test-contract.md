# FC-544 — contrato do teste de split Sandbox, sem execução

## Evidências reaproveitadas
- Titular informou em 05/12/2026 BRT que o split está habilitado no Sandbox. Habilitação declarada; comprovação pela API ainda pendente.
- FC512, execução 47106638826: cobrança sintética R$100, líquido R$99,01, dedução R$0,99. Comissão bruta 8% = R$8,00; percentual líquido nativo produziria R$7,92. Não assumir tarifa geral.
- FC517, execução 47111717751: conta principal PJ aprovada e elegível para preparação.
- FC530: subconta sintética existente, chave segregada com escopo de leitura. Não ampliar escopo.
- FC542/543: transferência interna e webhook terminal correlacionados comprovados; isso não prova split.

## Proposta de teste técnico B (não é aprovação da arquitetura comercial)
Conta principal emissora, cliente sintético existente FC492 inequívoco, única cobrança Pix fictícia R$100, destinatário FC530 inequívoco, sem novos clientes/subcontas, sem escrow. Referência inédita estável. Proposta de split fixo ao vendedor R$91,01 baseada somente na observação FC512; o residual esperado da conta emissora é R$8,00. Não informar walletId da própria emissora.

Antes da criação: aprovação específica do titular, CI integral, ambiente protegido asaas-sandbox, chave hmlg, host fixo, inventários completos, identidade inequívoca do destinatário/cliente, busca da referência, proteção persistente contra repetição, nenhum retry de escrita. Se não puder comprovar condições, bloquear.
Após criar: consultar a cobrança e o split por leitura; confirmar correspondência de referência, valor, recebedor, valor fixo, status pendente e netValue atual exatamente R$99,01. Se houver divergência, parar sem confirmar, sem refazer cobrança ou editar automaticamente. Não usar taxa histórica como garantia. A confirmação do pagamento fictício é uma etapa separada, com nova autorização específica e leitura prévia. Depois, comprovar status recebido, valor líquido efetivo, status e montante do split, residual e conservação em centavos. Se divergência, manter bloqueio e documentar.
Não usar como evidência comercial: não comprova retenção até entrega, chargeback, frete ou liberação posterior. Não habilitar escrow, não usar chave de vendedor, não criar operação real. Arquitetura A/B continua pendente de decisão fundamentada e homologação de retenção e tarifas. Nenhuma nova cobrança nesta FC.

## Referências oficiais
https://docs.asaas.com/docs/split-de-pagamentos
https://docs.asaas.com/docs/split-em-cobrancas-avulsas
https://docs.asaas.com/reference/criar-nova-cobranca
https://docs.asaas.com/reference/confirmar-pagamento
