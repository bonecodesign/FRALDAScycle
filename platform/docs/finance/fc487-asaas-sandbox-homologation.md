# FC-487 — Homologação financeira exclusivamente Sandbox

Em 02/12/2026, titular informou criação da conta normal e da conta Sandbox, e autorizou pagamentos, comissões, estornos e repasses simulados exclusivamente Sandbox, sem custo novo e sem movimentação real. Não houve autenticação na conta ainda. A autorização não se estende a produção, novos contratos ou coleta de dados reais.

## Primeira etapa: autenticação de leitura
- Sondagem independente, GET fixo em https://api-sandbox.asaas.com/v3/myAccount/status/.
- Somente chave nova com prefixo de homologação; sem redirecionamento, timeout 10s, sem corpo de solicitação. Rejeita chave de produção e ausente antes da rede.
- A saída contém apenas ok e code; não imprime status cadastral detalhado, credencial ou resposta.
- Executar somente em ambiente confiável com credencial Sandbox injetada por mecanismo seguro aprovado pelo titular. Não registrar valor em arquivo, histórico de comandos, Git, chat ou logs.
- Testes locais com respostas simuladas, Node 22.16.0: 5/5, sem falhas ou skips. Nenhuma autenticação externa comprovada.
- Prova de autenticação não equivale à aprovação cadastral, habilitação de split/escrow ou homologação comercial.

## Sequência após conexão comprovada
1. Conferir situação da conta e disponibilidade de produtos/testes, sem exposição de dados pessoais.
2. Pix fictício com referência única, cliente sintético autorizado, notificações desabilitadas; consultar pagamento e confirmar usando endpoint exclusivo Sandbox.
3. Validar conciliação, duplicidade, timeout, eventos fora de ordem e valores divergentes.
4. Homologar estornos, disputas, cartão tokenizado, Premium, split/subcontas e garantia somente quando disponíveis; nenhuma transferência a conta externa real.
5. Revisar tarifas reais contratadas e condições de marketplace separadamente, sem assumir tarifa zero.
6. Registrar evidências minimizadas. Não ativar runtime, flags ou produção.

A custódia de credenciais e o mecanismo de execução autenticada ainda dependem de confirmação. Não há workflow automático de rede ou armazenamento de segredo neste PR.

Fontes oficiais conferidas:
- https://docs.asaas.com/docs/sandbox
- https://docs.asaas.com/docs/autentica%C3%A7%C3%A3o-1
- https://docs.asaas.com/reference/consultar-situacao-cadastral-da-conta
- https://docs.asaas.com/reference/confirmar-pagamento
- https://docs.asaas.com/docs/o-que-pode-ser-testado

Matriz oficial permanece 48/70; frete item 12 STANDBY. Não alterar Supabase, backups ou configuração de produção.

## FC-488 — Custódia Sandbox autorizada
O titular autorizou armazenar exclusivamente a chave Sandbox em GitHub Environment Secrets. O conector atual não dispõe de ações administrativas de environments/secrets; leitura do endpoint environments também foi recusada. Nenhum ambiente ou segredo foi criado ou verificado.

Workflow candidato: .github/workflows/asaas-sandbox-authentication.yml. Execução exclusivamente manual, repositório original, main, ator e ator de reexecução bonecodesign, confirmação literal CONFIRMAR_ASAAS_SANDBOX, permissions contents: read, checkout fixado em SHA sem persistir credenciais. O único passo com acesso ao segredo é a sondagem GET; não faz deploy, não cria clientes, cobranças, webhooks, transferências ou arquivos de evidência contendo dados privados. O ambiente precisa ser configurado pelo titular **antes de armazenar a chave ou executar**. O workflow não cria proteções de ambiente automaticamente.

Após merge e revisão:
1. Settings > Environments > New environment: asaas-sandbox.
2. Restringir deployment branches/tags exclusivamente à branch main (não habilitar tags ou outras branches). Configurar Required reviewers com titular ou revisor independente autorizado, sem dispensar proteção. Se impedir autoaprovação, é necessário revisor distinto; não fingir independência. Não armazenar chave enquanto o acesso não estiver restrito. Conferir regras e proteção de main contra mudanças não revisadas.
3. Em https://sandbox.asaas.com/ gerar chave exclusiva de homologação; prefixo $aact_hmlg_. Não usar produção. Armazenar somente no Environment secret ASAAS_SANDBOX_API_KEY, não em Repository secrets, código ou chat.
4. Actions > Asaas Sandbox — autenticação somente leitura > Run workflow na main > CONFIRMAR_ASAAS_SANDBOX. Revisar a execução e autorizar pelo ambiente; somente o marcador {"ok":true,"code":"sandbox_authenticated"} comprova autenticação de leitura.
5. Se houver dúvida sobre chave, revogar no Sandbox e não executar; não desativar proteção para destravar o teste. Nenhuma etapa autoriza produção.

Referências: https://docs.github.com/en/actions/how-tos/deploy/configure-and-manage-deployments/manage-environments e https://docs.asaas.com/docs/autentica%C3%A7%C3%A3o-1 .

## Atualização consolidada em 06/12/2026 — estado observado (FC-554)

Este registro atualiza as pendências históricas acima, sem promover gates comerciais nem substituir as evidências originais. Não executar novamente testes positivos já comprovados.

| Frente | Evidência | Limite |
|---|---|---|
| Autenticação e Pix | FC497, run 47009908002: RECEIVED R$20, conforme FC498 | Sandbox, sem efeitos locais |
| Estorno | FC511 run 47085986490, REFUNDED/DONE R$20, conforme FC512; webhook PAYMENT_REFUNDED registrado na FC534 | Não prova todas as hipóteses de estorno parcial ou disputa |
| Cartão tokenizado | FC524 run 47143945513, job 144386682675: ok=true, CONFIRMED, R$20, tokenizedInRun=true | Não equivale a crédito disponível ou chargeback homologado |
| Premium | FC525 run 47157167533, job 144434293481: ok=true, sandbox_premium_payment_and_cancellation_observed, R$14,90, CONFIRMED, subscriptionDeleted=true | Primeira mensalidade e encerramento; segundo ciclo e eventos externos específicos não comprovados |
| Subconta | FC530 run 47413864340; docs/evidencias/FC530_SANDBOX_SUBACCOUNT_HOMOLOGATION_2026-12-04.md | Custódia verificada; segredo temporário removido e credencial revogada conforme registro |
| Transferência | FC542 run 47586820240 e evento TRANSFER_DONE correlacionado, FC534/543 | Transferência fictícia R$1; não prova todos os estados de falha |
| Split | FC549 run 47664784294: already_configured_no_write; FC544 run 47669609108 job 146145413263: RECEIVED/DONE, directVerified=true, settlementObserved=true | Bruto 10000, líquido 9901, vendedor 9101, residual 800 centavos. Listagem geral vazia; consulta individual comprovada. Taxa observada não é tarifa contratual |
| Escrow | FC552, runs 47716901776 e 47717246909: HTTP 404 em ambos os escopos | Disponibilidade, custo, retenção e liberação não comprovados. Nenhuma ativação. Não repetir diagnóstico idêntico |
| Chargeback | FC533 proteção interna de reversão pendente; FC522/524 cartão já existente | Elegibilidade atual e ciclo externo não comprovados. FC553 teve gravação bloqueada pelo conector; não contornar controle nem executar mutação. Consulta manual autorizada ao painel Sandbox ou Work, sem novos custos |

Próximos requisitos: comprovar elegibilidade atual do cartão FC522 de R$20 exclusivamente por leitura; autorização específica antes de qualquer contestação simulada; esclarecer Escrow com fornecedor e tarifa/arquitetura comercial. Verificar também cobertura dos webhooks de pagamento e recorrência, sem confundir testes internos com entrega externa. Preservar matriz oficial até revisão formal; NO-GO comercial. Nenhuma nova cobrança, transferência, ativação ou contratação nesta atualização.

## FC-555 — verificação independente do inbox após contestação FC522 (06/12/2026)

Relato anterior do painel Sandbox: cobrança FC522 de R$20, contestação REJECTED e estorno DONE às 21:11:16 BRT. Sem nova simulação. Consulta independente ao Supabase existente em transação READ ONLY: inbox contém 2 PAYMENT_REFUNDED e 1 TRANSFER_DONE; nenhum evento específico PAYMENT_CHARGEBACK observado. Segundo PAYMENT_REFUNDED recebido 06/12 às 21:11:19.595138 BRT, candidate=payment_refund_candidate, status=pending, attempt_count=0, payment_id presente, payload_sha256 com comprimento 64, reconciled_at nulo. O primeiro estorno é de 05/12 às 14:13:03 BRT. A coincidência temporal com FC522 corrobora recepção; não prova vínculo inequívoco sem comparação da identidade nem impacto de saldo. Não publicar identificadores, hashes reais ou payload.

Pendência objetiva: extrato autenticado do Asaas Sandbox, obtido por painel ou GET /financialTransactions conforme https://docs.asaas.com/reference/recuperar-extrato ; correlacionar pelo paymentId da FC522, tipo, valor, data e eventual tarifa/crédito original, com histórico de estorno DONE e o inbox. Não presumir débito exato ou saldo líquido, sobretudo se crédito original não liquidado. Diferenciar estorno concluído de evento de disputa: https://docs.asaas.com/docs/webhook-para-cobrancas . Nenhum workflow de extrato localizado no código via busca financialTransactions. Não repetir chargeback, não forçar reconciliação do worker, não inserir registros ou liberar repasses. Consulta ao banco não alterou dados. Gate contábil segue pendente; NO-GO comercial preservado.

### Evidência de extrato fornecida pelo titular (06/12/2026, 21:45 BRT)
Captura do painel sandbox.asaas.com, 1080 x 2400, SHA-256 do arquivo recebido ccf5c1cddd8f4e231f224e8bcb6f94666515342a483741733950975962b32edf. A mesma fatura sintética é referenciada nas três descrições: bloqueio de saldo devido ao chargeback -1912 centavos, saldo 20605; cancelamento do bloqueio +1912, saldo 22517, datado de 06/12; estorno da fatura datado de 06/12 (valor parcialmente cortado, saldo final não visível). Saldo anterior inferido 22517; diferença do par bloqueio/desbloqueio zero. O valor líquido bloqueado não comprova a tarifa contratual. Estorno de 2000 centavos relatado anteriormente, saldo teórico após estorno 20517 se nenhum outro lançamento; não certificado pelo recorte. Não publicar imagem bruta ou números de fatura/transação. A captura corrobora impacto contábil do chargeback, mas não é consulta autenticada independente via API nem prova vínculo inequívoco com payment_id do inbox. Falta apenas complementar o recorte do lançamento de estorno e verificar identidade cruzada, tarifa/crédito original se exigido, além da conciliação interna pendente. Sem nova simulação ou alterações de dados.

### Complemento do extrato — conciliação aritmética concluída (21:46 BRT)
Segunda captura fornecida pelo titular, 1080 x 2400, SHA-256 calculado sobre arquivo recebido: 07e7e294c88860ac3d4bd4c3f82c4051b184a2f9a8a6d1da90f9a3190f330b56. Primeiro arquivo também teve digest reconferido. Mesma fatura sintética nas quatro movimentações: saldo anterior inferido 22517 centavos; bloqueio -1912 => 20605; cancelamento do bloqueio +1912 => 22517; estorno -2000 => 20517; estorno da taxa de cartão +88 => 20605. Saldo final explícito 20605. Movimento líquido -1912; divergência entre saldo calculado e mostrado zero. Par bloqueio/desbloqueio se anula. Taxa devolvida de 88 centavos equivale a 4,4% do bruto fictício, sem inferência de tarifa comercial. As capturas comprovam a sequência financeira no extrato fornecido, não a identidade autenticada via API com o payment_id do inbox nem o processamento interno; evento permanece pending na última consulta e nenhum evento específico de disputa foi observado. Não repetir chargeback, nem promover gate comercial. Evidência de extrato fechada no escopo documental/aritmético; vínculo inequívoco e conciliação interna permanecem pendentes. Sem publicação das imagens ou IDs, sem novas operações.

## FC-574 — retomada após recuperação (09/12/2026)

FC570–573 concluídas no repositório privado de recuperação: igualdade COPY de 621 linhas/207 entradas do arquivo existente, metadados da aplicação e permissões reconciliadas no escopo documentado, Auth/Storage/Realtime/Vault/RLS sintéticos, comparação mock de Edge e prova sintética de sequências/gatilho próprio. Não equivalem a recuperação operacional integral; requisito 57 permanece parcial, sem promoção de matriz ou liberação. Evidências completas permanecem no repositório privado.

FC572 confirmou somente por leitura que o receptor implantado v7 difere do candidato FC557: a v7 ignora eventos específicos de chargeback, enquanto o candidato os classifica como evidência. Ambas apresentaram falhas não tratadas para JSON null e erro de transporte. FC574 corrige exclusivamente o candidato: rejeita corpo inválido, retorna 503 em falhas de inbox/configuração/resposta inesperada, mantém deduplicação e ausência de transição financeira; testes mock aguardam CI. Não altera a função implantada nem credenciais. Não confundir teste simulado com Deno real ou entrega externa.

Pendências sem repetição: correlacionar a identidade FC522 entre extrato e inbox e verificar conciliação interna em ambiente autorizado; revisão de runtime e eventual deploy Sandbox com autorização específica, sem replay; disponibilidade/condições de Escrow (404 já documentado, não ativar nem repetir diagnóstico); segundo ciclo Premium e tarifas contratadas. Preservar evidências já positivas de Pix, cartão, estorno, transferência, split e primeiro ciclo. Não criar cobranças, movimentar dinheiro ou contratar serviços. NO-GO comercial.
