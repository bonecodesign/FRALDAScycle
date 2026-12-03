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
