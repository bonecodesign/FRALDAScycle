# FC-517 — elegibilidade do vendedor fictício
03/12/2026. Titular autorizou preparar e criar uma única subconta exclusivamente Sandbox, condicionada a zero custos reais, sem TinyFish. FC516 run 47106638826: dedução observada R$0,99 na cobrança fictícia R$100, inventário vazio, split ainda não verificado.

A conta-pai deve ser PJ segundo documentação oficial. O modo CONSULTAR_ELEGIBILIDADE_VENDEDOR consulta status, dados comerciais e inventário, somente GET. Retorna tipo de pessoa, aprovação e classificação do inventário; não expõe CPF/CNPJ, nomes, e-mails, IDs ou chaves. Não comprova habilitação de split nem autoriza POST.

Se PF ou tipo desconhecido, não mudar cadastro nem inventar CNPJ para contornar requisito. Avaliar com fornecedor carteira independente de teste autorizada ou prosseguir cartão enquanto requisito é esclarecido. Se PJ aprovada, preparar identidade sintética no formato aceito, verificar ausência de duplicidade, habilitação exclusiva Sandbox, ausência de custos reais e custódia segura da apiKey retornada; não usar dados de terceiros, não ativar BaaS/escrow nem contratar. Criação posterior somente após esses gates. Nenhuma alteração de arquitetura aprovada implicitamente. Produção continua bloqueada.

Habilitação do split: exclusivamente no painel Sandbox, Integrações > Segurança > Habilitar Split de pagamento, confirmação pelo titular. Não desativar proteções. Autoaprovação de subcontas disponível em Minha conta > Configurações > Sandbox. Reutiliza workflow existente com novo modo manual e ambiente asaas-sandbox protegido. Reexecutar run antiga não usa novo código; primeira execução na main após CI. Sem promover matriz.

Fontes oficiais verificadas:
https://docs.asaas.com/reference/criar-subconta
https://docs.asaas.com/reference/recuperar-dados-comerciais
https://docs.asaas.com/docs/split-de-pagamentos
https://docs.asaas.com/docs/aprova%C3%A7%C3%A3o-de-contas
https://docs.asaas.com/docs/como-configurar-sua-conta-no-sandbox
