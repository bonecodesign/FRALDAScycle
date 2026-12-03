# FC-522 — cartão tokenizado Sandbox e bloqueio de custódia da subconta
03/12/2026. Titular informou habilitação das três configurações Sandbox (split, autoaprovação, tokenização). Não é prova autenticada de habilitação. FC521 comprovou PJ aprovada/inventário vazio. Sem TinyFish. Não criar subconta ainda: POST /accounts retorna apiKey uma única vez, repositório principal público, conector GitHub não dispõe de escrita em Environment Secrets. A criação exige um caminho de custódia privado, imediato e verificado, não logs/artefatos públicos, não reaproveitar chave-pai como chave de criptografia, não descartar chave nem alterar whitelist para recuperar depois. Avaliar custódia no ambiente protegido existente com segredo independente ou acesso autorizado à subconta e rotação controlada; submeter escolha ao titular. Não criar serviços ou custos, BaaS ou escrow.

## Frente independente
Preparar homologação de cartão tokenizado com credencial Sandbox existente e cliente FC492. Não aciona runtime, não altera regras ou direitos. Token gerado pela API exclusivamente a partir do cartão fictício publicado pelo Asaas, CPF de teste já utilizado, nome fictício e IP reservado do exemplo oficial. Dados de contato necessários apenas da conta-pai autorizada, obtidos em memória; não expor endereço ou identificadores da conta, token, cartão, corpo de erro ou API key. Caso contato ausente/incompatível, abortar. Não usar dados de terceiros. Sem token persistido; nenhum cartão real.

A primeira execução manual pode criar UMA cobrança fictícia de R$20 com referência fc522 fixa, depois de confirmar ausência, tokenizar e conferir novamente ausência. Processamento do cartão imediato, timeout 65s nos POSTs e sem retry. Reexecuções (run_attempt>1) somente GET. Em caso inconclusivo não iniciar outra execução de criação até conciliação. Cobrança existente validada por ID, cliente, referência, descrição, valor, cartão, ausência de split/refund/subscription/installment. Ler estado autenticado CONFIRMED ou RECEIVED. CONFIRMED não equivale a saldo disponível. Nunca permitir transição financeira local, benefício Premium, repasse ou produção. Nenhuma recusa/chargeback/webhook/recorrência real comprovados pelo teste positivo. A resposta de sucesso na criação não basta; ler por ID e reconciliar.

## Execução
9 novos testes com fakes, CI 5/5 antes do merge. Manual workflow asaas-sandbox-card.yml, main, string TESTAR_CARTAO_FICTICIO e aprovação asaas-sandbox. Seguir sem TinyFish. Não iniciar antes da aprovação de todos os testes; autorização de teste é exclusiva do Sandbox. Não repetir cobranças/alterar PIX FC492 ou crédito FC501. Premium R$14,90 mensal permanece regra aprovada; validação separada, com cancelamento para evitar recorrência fictícia abandonada. Não promover matriz.

## Referências oficiais consultadas
https://docs.asaas.com/reference/criar-subconta
https://docs.asaas.com/docs/criacao-de-subcontas
https://docs.asaas.com/docs/aprova%C3%A7%C3%A3o-de-contas
https://docs.asaas.com/reference/tokenizacao-de-cartao-de-credito
https://docs.asaas.com/reference/criar-cobranca-com-cartao-de-credito
https://docs.asaas.com/docs/cobrancas-via-cartao-de-credito
https://docs.asaas.com/docs/testando-pagamento-com-cart%C3%A3o-de-cr%C3%A9dito
