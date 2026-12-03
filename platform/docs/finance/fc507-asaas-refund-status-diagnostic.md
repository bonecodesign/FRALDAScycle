# FC-507 — diagnóstico limitado do estado de estorno FC492

FC506: run 47083998976 attempt 1 job 144175071638, main 21d884427a30bcc7793b38c44d4d19fa94132022, 03/12/2026 07:15 BRT. Consulta GET comprovou um item R$20, descrição esperada e ausência de split nos dois históricos, cobrança RECEIVED, status de estorno desconhecido na lista PENDING/DONE/CANCELLED. Não prova devolução. FC501 já comprovou crédito fictício R$100 e POST aceito; não repetir crédito ou estorno. A documentação oficial lista apenas PENDING/DONE/CANCELLED, e o endpoint de confirmação é exclusivo de estorno pendente no Sandbox. Não inferir pendência ou erro a partir de UNKNOWN.

Reutiliza workflow protegido FC503 somente GET; amplia saída diagnóstica com lista fixa de rótulos candidatos (não são novos estados homologados do Asaas), tipo de campo ausente/nulo/inválido e formato não reconhecido, sem copiar strings arbitrárias, identificadores, recibos ou dados da conta. Compara valores brutos internamente para evitar concordância falsa entre estados distintos mascarados como UNKNOWN. Se rótulo não estiver na lista, será necessário verificar pelo painel ou suporte oficial; não ampliar permissões para expor conteúdo. Reconciliação continua exigindo REFUNDED/DONE R$20 em ambos os históricos, sem transição financeira local. Quatro testes novos e regressão FC503 pendentes de CI. Nenhuma escrita externa, nenhum novo workflow ou segredo. Após CI e merge, somente consulta manual protegida se necessária.

Documentação oficial verificada em 03/12/2026:
https://docs.asaas.com/docs/estornos
https://docs.asaas.com/reference/listar-estornos-de-uma-cobranca
https://docs.asaas.com/reference/confirmar-estorno
https://docs.asaas.com/changelog/endpoints-para-simula%C3%A7%C3%A3o-do-fluxo-de-estorno-em-sandbox

Não promover matriz, ativar produção, confirmar estorno desconhecido ou iniciar outras transações para compensar.
