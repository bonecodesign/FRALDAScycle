# FC-530 — Homologação da subconta Asaas Sandbox

Data: 2026-12-04

## Escopo concluído

- Criada uma única subconta sintética no Asaas Sandbox, com escopo operacional restrito.
- A chave da subconta foi custodiada exclusivamente como segredo protegido do ambiente `asaas-sandbox`.
- A prova de custódia do escritor temporário foi concluída, com limpeza do segredo sintético de teste.
- A validação final somente-leitura da chave do vendedor foi concluída com sucesso.
- Nenhum identificador de conta, valor de chave, dado pessoal, cobrança, cliente ou operação comercial foi registrado nesta evidência.

## Evidências de execução

| Controle | Resultado |
| --- | --- |
| Criação e custódia da subconta | concluída |
| Escrita temporária de custódia | concluída e limpa |
| Validação somente-leitura | concluída |
| Execução final de leitura | run 47413864340 — sucesso |
| Operações comerciais | não executadas |

## Próximo controle

A credencial temporária de escrita deve ser revogada e seu segredo de ambiente removido após confirmação explícita de ação final.


## Encerramento do acesso temporário

Concluído após confirmação explícita do responsável:

- segredo temporário `FC_SELLER_CUSTODY_WRITER` removido do ambiente protegido;
- credencial fine-grained temporária de escrita revogada;
- segredo persistente da subconta Sandbox preservado;
- nenhuma chave, identificador ou dado pessoal foi exposto.
