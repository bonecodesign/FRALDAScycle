# FC-512 — comissões e split: pré-validação somente leitura

FC511 concluiu Pix e estorno integral no Sandbox (run 47085986490, attempt 2, job 144185691387, REFUNDED/DONE R$20). FC501 comprovou crédito fictício R$100 (run 47017716211), não uma venda comercial. Em 03/12/2026 o titular autorizou continuar sem TinyFish. Não contratar, criar subconta, expor credencial, ativar split/escrow, pagar, transferir ou ativar produção nesta etapa.

## Regras mantidas
Modelo econômico e FIN-GATE vigentes: 8% produto bruto; vendedor suporta processamento do produto; 2,5% cada participante da troca; 5% logística; Premium R$14,90; doação institucional sem cobrança. FIN12 processamento de frete permanece standby. Sem alteração de regra. Wallet e pagamento genérico já preservam totais antes da tarifa do PSP; adaptador Asaas nativo não implementa split.

Documentação Asaas: percentual incide sobre netValue após tarifas. Split fixo permitido; recebedor deve possuir conta própria e walletId; não se usa walletId da própria conta criadora. Split inicialmente bloqueado em contas novas, habilitação pela conta principal via Integrações > Segurança e confirmação do titular. Subconta/credenciais e retenção exigem análise específica; criação retorna nova apiKey e pode acionar ativação por e-mail. Não criar contas sintéticas com dados pessoais arbitrários.

## Evidência sem nova cobrança
GET autenticação Sandbox, cliente FC492 e cobrança existente FC501 por referência exata, leitura por ID, valor R$100, PIX, RECEIVED, sem split/estorno. Verificar netValue em centavos; diferença gross-net é dedução observada nessa cobrança específica, não preço contratual nem tarifa geral. Simular venda de mesmo valor: plataforma=8% bruto arredondado em centavos, vendedor=net-comissão, conservação gross=tarifa+plataforma+vendedor; insuficiência bloqueia repasse. Comparar 8% líquido (errado para regra atual). Não interpretar o crédito FC501 como venda ou split efetivamente processado.

GET /accounts?limit=2&offset=0 apenas classificação none/exists_unverified/unavailable; sem log de registros, IDs, chaves, documentos ou e-mails. Não selecionar subconta existente. Não comprova habilitação do split, KYC ou carteira elegível. Se existir destinatário, verificar identidade e autorização antes de usar. Nenhuma nova escrita, mesmo em reexecução.

## Caminhos de arquitetura para deliberação (não aprovados)
A) Cobrança na conta do vendedor, split fixo da comissão de 8% bruto à carteira FraldaCycle, dedução de processamento no vendedor; requer credencial segregada, KYC/arranjo elegível, disponibilidade de retenção até entrega e análise de custos.
B) Cobrança na conta principal, repasse ao vendedor calculado a partir de líquido confirmado; exige mecanismo documentado de ajuste antes da liquidação e retenção. Não assumir que split percentual ou edição posterior garanta centavos e proteção. Não selecionar arquitetura sem confirmar fornecedor e titular.
Ambos dependem de teste com destinatário sintético inequívoco, autorização de habilitação Sandbox e comprovação de split liquidado versus saldo retido. Escrow tem custo potencial por subconta e expiração automática; decisão própria, não ativar por padrão. Tarifa de frete continua indefinida.

## Próxima execução
PR com nove novos testes simulados; CI 5/5 antes de merge. Workflow asaas-sandbox-split-preflight.yml: Run workflow main CONSULTAR_SPLIT_SANDBOX, aprovação do ambiente existente asaas-sandbox. Conector sem despacho manual; titular pode iniciar primeira execução no GitHub, reexecuções somente leitura quando cabíveis pelo conector. Não usar TinyFish. Sem promover matriz ou homologar split com esta consulta.

Fontes oficiais consultadas em 03/12/2026:
https://docs.asaas.com/docs/split-de-pagamentos
https://docs.asaas.com/docs/split-em-cobrancas-avulsas
https://docs.asaas.com/reference/listar-subcontas
https://docs.asaas.com/docs/criacao-de-subcontas
https://docs.asaas.com/docs/split-para-contas-com-conta-escrow
https://docs.asaas.com/docs/habilitando-a-conta-escrow-para-as-subcontas
