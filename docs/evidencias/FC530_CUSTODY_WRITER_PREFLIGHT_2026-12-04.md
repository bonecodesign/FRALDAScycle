# FC-530 — evidência da prova de custódia sintética

- Data: 04/12/2026
- Ambiente protegido: `asaas-sandbox`
- Finalidade: validar, antes de qualquer criação de subconta, a capacidade de guardar e remover um segredo de vendedor pelo fluxo protegido.
- Execução aprovada: workflow FC-530 de prova de custódia, execução nº 4.
- Resultado: **aprovado** — marcador `FC530_CUSTODY_WRITER_OK`.
- Escopo do teste: um único segredo sintético de prova; nenhum valor foi exibido em logs.
- Limpeza: concluída e conferida pelo próprio workflow antes da finalização.
- Segurança: nenhuma chamada à Asaas, pagamento, conta real ou operação comercial foi realizada.

## Correções aplicadas durante a prova

1. PR #430: removeu flag incompatível na listagem de segredos.
2. PR #431: removeu flag incompatível na exclusão e restaurou a garantia de limpeza.

## Próximo gate

A criação de uma nova subconta restrita na Asaas Sandbox continua dependente de confirmação específica no momento da ação. A subconta anterior permanece encerrada e não será reutilizada.
