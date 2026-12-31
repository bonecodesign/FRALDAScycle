# Solicitação de exclusão de conta — beta

## Escopo comprovado

O titular autenticado pode registrar uma solicitação de exclusão com protocolo, confirmação explícita e repetição idempotente. A solicitação é privada; terceiros não a consultam. Uma pessoa administrativa autorizada pode analisar o pedido de forma independente, com versão, justificativa, foto das pendências e auditoria.

## Limite deliberado

A análise não encerra a conta nem remove dados. As respostas mantêm `closureAllowed: false`, `erasureAllowed: false` e retenção em revisão. Prazos, fundamentos legais e retenção aguardam decisão documentada do fundador; identidade e operação de purga continuam bloqueadas até haver escopo e autorização específicos.

Quando o prazo de sete dias termina e não existem obrigações operacionais abertas, a manutenção prepara uma única fotografia técnica por solicitação. Ela conta identidade/acesso, endereços, perfis familiares, consentimentos, transações e chamados, separando categorias sem decidir o que deve ser apagado. O inventário permanece `awaiting_legal_review` e `automaticErasureAllowed: false`; nenhuma instrução `DELETE` ou estado fictício de exclusão é introduzido.

## Evidência automatizada

`tests/privacy-deletion-http-postgres.test.mjs` comprova o fluxo privado por HTTP/PostgreSQL, a análise independente, a idempotência, a auditoria e a preservação da conta.

## Reconciliação das quatro tarefas de retenção/Termos — 30/12/2026

| Tarefa do gate | Evidência técnica/documental já existente | Estado para aceite |
| --- | --- | --- |
| `approve-retention-by-category` | Inventário e plano técnico de retenção classificam dados e preservam `pending_professional_review`. Ver também `docs/consent-and-data-rights-preactivation.md`. | O fundador aprovou cinco anos para a versão/hash do consentimento infantil após encerramento; as demais categorias e justificativas ainda aguardam decisão. Prazos no código não são prova de execução. |
| `approve-final-legal-documents` | Catálogo versionado de Termos/Privacidade e histórico de aceite estão implementados; documentos atuais continuam em rascunho e a rota recusa aceite real. Ver `docs/account-terms-beta.md`. | Pendente de decisão datada do fundador sobre versão final e autorização separada de ativação. Não aceitar termos de teste como aceite real. |
| `run-authorized-purge` | Pedido autenticado, janela cancelável e inventário técnico estão preparados; `automaticErasureAllowed=false` e nenhuma exclusão automática é autorizada. | Pendente de decisão de retenção do fundador, autorização específica e execução observada em escopo isolado. Não executar purga de produção. |
| `verify-material-change-notice` | Preferências e recibos de versão têm mecanismos técnicos; não há comprovação de aviso real associado a documentos finais ativos. Ver `docs/consent-and-data-rights-preactivation.md`. | Pendente de conteúdo aprovado e ensaio autorizado da comunicação/aceite; nenhuma mensagem externa foi enviada. |

Esta reconciliação evita repetir testes de aceite, inventário ou retenção. Não preenche evidência/aceite do gate, não altera os estados dos requisitos 45/46 e não remove o NO-GO.

## Endurecimento de bloqueios técnicos — 07/11/2026

O inventário para análise jurídica somente pode ser preparado se todas as seis contagens obrigatórias de pendências internas forem **inteiros seguros iguais a zero**: transações ativas, casos de pagamento, disputas operacionais, bloqueios de conteúdo, ações de armazenamento pendentes e disputas familiares. Uma contagem ausente, nula, textual, negativa ou não finita passa a manter o pedido em `awaiting_obligations`, sem inventário e sem autorização de exclusão.

O cálculo informativo do andamento também trata contagens negativas como pendentes. A rotina de manutenção aceita no máximo 50 solicitações por execução (inteiros 1–50), com recusa prévia de valores inválidos. Testes unitários verificam esses bloqueios sem comunicação externa. Permanecem pendentes a decisão do fundador sobre retenção por categoria, confirmação de identidade, capacidade de atendimento e autorização de qualquer purga.

O requisito formal 45 continua **parcial** e `automaticErasureAllowed: false` é preservado.

## Plano técnico de retenção — 10/11/2026

Quando o inventário chega a `ready_for_review`, a manutenção prepara também o plano idempotente `FC-CLOSURE-RETENTION-1`. O código legado inclui valores padrão para diversas classes (financeiro/aceites 5 anos; suporte comum e eventos de segurança 12 meses; marketing 30 dias; navegação 90 dias; logs 30 dias/IP integral 7 dias; backup infantil até 30 dias). **A presença desses valores no plano não prova aprovação do fundador nem fundamento jurídico por categoria.** No registro de 30/12/2026, somente os intervalos com decisão interna explícita são classificados como decididos; os demais aparecem como proposta ou pendentes em `docs/privacy-retention-decision-register-2026-12-30.md`. Chamados precisam ser classificados entre comuns e financeiros/jurídicos antes de qualquer execução.

O banco mantém `policy_status=pending_professional_review`, `execution_allowed=false` e `automatic_erasure_allowed=false`. O valor é um estado técnico legado de política ainda não registrada no sistema; não exige, por si só, que um profissional externo seja nomeado. O plano não contém SQL de exclusão, não encerra a conta, não contata fornecedor e exige futuros comprovantes de eliminação externa.


## Modelo atual de decisão — 30/12/2026

O fundador é o único aprovador do projeto neste estágio. “Aprovação jurídica” nesta preparação significa decisão interna do fundador, com apoio analítico do assistente; não significa parecer profissional. A retenção da evidência de consentimento infantil (somente versão/hash) por até cinco anos está aprovada internamente. Outros intervalos só são tratados como decisões internas quando houver referência explícita à decisão correspondente no registro de retenção; os valores restantes do plano legado continuam propostas/padrões técnicos. A versão final de Termos/Privacidade, qualquer purga e qualquer comunicação continuam sem autorização até decisões específicas e provas técnicas. Este ajuste não permite exclusão real, não altera `automaticErasureAllowed=false` e não muda o estado da matriz.
