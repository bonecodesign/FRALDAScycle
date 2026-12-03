# FC-498 — estorno integral do primeiro Pix fictício

Pré-requisito FC497: run 47009908002, tentativa 1, job 143924768257 comprovou RECEIVED de R$20 e conciliação sem transição local. Titular autorizou estorno exclusivamente Sandbox em 02/12/2026.

Escopo: somente cliente/referência FC492, cobrança original R$20 Pix e histórico de estorno do próprio FC498. Nenhuma nova cobrança, cliente, split, transferência, alteração hospedada ou ativação comercial. Chave Sandbox já protegida; não gerar outra. GET fixo de autenticação e referências exatas; bloqueio de ausência, duplicidade, divergência de cliente, valor, meio, split ou histórico parcial/cancelado/desconhecido. Um POST /payments/{id}/refund com value 20, descrição própria; confirmação de pendência própria via POST /sandbox/payment/{id}/refund/confirm. Se concluído, apenas consulta. Reexecução da mesma run somente leitura; timeout ou rejeição exige diagnóstico antes de nova tentativa. Grupo de concorrência compartilhado com Pix FC492. Não garante exclusão de concorrência externa ou idempotência do provedor.

Evidência exigida: GET da cobrança REFUNDED, exatamente um estorno próprio de R$20 com status DONE, conciliação do valor original, financialTransitionAllowed:false. Status pendente não é êxito. Saldo insuficiente por tarifa pode retornar HTTP400 mesmo no Sandbox; não depositar dinheiro real, não criar nova cobrança ou alterar valor para contornar. Se ocorrer, investigar antes de qualquer novo teste. Não testar falha ou estorno parcial na mesma cobrança. Webhook real não homologado.

Após CI 5/5 e integração, workflow manual na main CONFIRMAR_ESTORNO_FICTICIO e aprovação humana no ambiente asaas-sandbox já existente. CONSULTAR_ESTORNO_FICTICIO somente leitura. Nenhuma chamada externa feita na preparação. Dez testes simulados novos aguardam CI. Sem promoção da matriz.

Fontes oficiais verificadas 02/12/2026:
https://docs.asaas.com/reference/estornar-cobranca
https://docs.asaas.com/reference/confirmar-estorno
https://docs.asaas.com/docs/estornos
https://docs.asaas.com/changelog/endpoints-para-simula%C3%A7%C3%A3o-do-fluxo-de-estorno-em-sandbox (24/11/2026)
