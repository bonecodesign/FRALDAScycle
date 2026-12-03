# FC-525 — assinatura Premium fictícia: primeira cobrança e encerramento
03/12/2026. FC524 confirmou cartão tokenizado R$20 no Sandbox (run 47143945513). Preserva decisão FC-DEC-2026-10-30: R$14,90 mensal, benefícios apenas após conciliação autenticada do webhook, cancelamento preserva período pago. Não altera runtime, planos, cobrança comercial ou flags.

## Teste isolado
Cliente FC492 já validado, tokenização com cartão fictício oficial e contatos próprios autorizados, reutiliza padrão FC522; sem guardar token, dados de cartão ou contatos. Referência fixa fraldacycle-fc525-synthetic-premium-v1. Busca incluindo removidas antes de criação e antes de POST. Uma assinatura MONTHLY, valor 14,90, vencimento no dia de São Paulo, maxPayments=1 (limite documentado, somente para conter teste; não modifica regra recorrente do produto). Timeout 65s nas mutações; nenhuma retentativa automática. Reexecução sempre somente leitura. Se já existir, não recriar nem remover em modo criar. Modo ENCERRAR_PREMIUM_FICTICIO explícito permite fechar somente assinatura correspondente, após validação de identidade. Nova execução manual exige aprovação asaas-sandbox. Não repetir POST após resposta incerta: consultar primeiro.

Conferir assinatura por referência, cliente, ID, descrição, tipo, valor, ciclo, limite, ausência de split e campo deleted. Conferir cobrança individual vinculada ao ID de assinatura, cliente, valor e cartão; CONFIRMED/RECEIVED. Não depender de referência de cobrança herdada automaticamente. Cancelar somente assinatura recém-criada neste run ou em modo de encerramento explícito. Confirmar deleted:true na resposta e na listagem incluindo removidas, e comprovar que primeira cobrança paga permanece vinculada. Sem primeira cobrança paga, teste não homologa mesmo que encerramento tenha êxito. Se falha impedir encerramento, investigar primeiro; limite de uma cobrança evita recorrência ilimitada, não prova cancelamento. Não cancelar ou estornar cobranças FC492/501/522. Não alterar benefícios, saldo ou estado local.

Não testa segundo mês, carência, recusa, webhook real, chargeback, saldo disponível, split ou escrow. Não promover matriz. Custódia de subconta FC522 ainda pendente; sem TinyFish, novos serviços ou produção.

## Execução
10 testes novos simulados e CI 5/5 antes de merge. Workflow asaas-sandbox-premium.yml, main, digitar TESTAR_PREMIUM_FICTICIO e aprovar ambiente. CONSULTAR_PREMIUM_FICTICIO somente leitura; ENCERRAR_PREMIUM_FICTICIO recuperação condicionada à identidade e autorização. Nunca criar mais de uma assinatura com referência fixa.

## Documentação oficial consultada
https://docs.asaas.com/reference/criar-assinatura-com-cartao-de-credito
https://docs.asaas.com/reference/listar-assinaturas
https://docs.asaas.com/reference/listar-cobrancas
https://docs.asaas.com/reference/remover-assinatura
https://docs.asaas.com/docs/criando-assinatura-com-cartao-de-credito
