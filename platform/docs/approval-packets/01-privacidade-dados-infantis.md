# FC-GATE-PRIV — Pacote decisório: dados infantis e perfis familiares

**Governança em 30/12/2026:** pacote de decisão interna do fundador, com apoio do assistente em pesquisa, análise de riscos e organização das evidências. O fundador é o único aprovador disponível; as funções jurídico, privacidade e segurança no plano representam dimensões de análise, não pessoas distintas nem revisão independente. **NÃO ATIVAR COLETA**. O registro será uma decisão interna, não parecer jurídico profissional, RIPD concluído ou declaração de conformidade LGPD.

## O que está decidido no projeto e não deve ser reinventado

- A decisão de produto `docs/decisions/FC-DEC-2026-11-03-governanca-juridica-produto.md` restringe o perfil infantil a **data de nascimento e emoji**; nome, apelido, foto, gênero, peso, saúde, documento e localização infantil são excluídos da coleta planejada.
- A finalidade definida é **faixa etária e adequação da vitrine**, não o compartilhamento de data completa com anunciantes, entregadores, instituições ou marketing. Sinais destinados a parceiros são limitados a faixas amplas sob condições adicionais.
- O responsável declara maioridade e vínculo; o consentimento específico é versionado, não presumido. Criação, correção, remoção e contestação são operações separadas com auditoria minimizada. Remover o último perfil desativa personalização, preservando a conta quando cabível.
- A funcionalidade `CHILD_PROFILES_ENABLED` permanece **false por padrão**; também há uma barreira independente de ativação. **Não alterar flags para simular homologação.**
- Evidência técnica existente: `docs/family-profile-foundation-beta.md`, `tests/family-profile-foundation.test.mjs`, `tests/child-profile-http-postgres.test.mjs`, `tests/child-data-emergency-access-postgres.test.mjs`, `tests/registration-draft-postgres.test.mjs`.
- **IDs impactados na matriz:** 26, 27, 28, 31, 32, 33, com interfaces de revisão adicionais aos IDs 45 e 46. Todos permanecem nos estados registrados em `docs/requirements-matrix.json`.

## Inventário técnico do ciclo de vida — 30/12/2026 (para revisão; não aprovado)

Esta tabela consolida decisões técnicas já documentadas para apoiar PRIV-04 e o pacote pré-piloto. **Não aprova base legal, prazo, necessidade, eliminação ou ativação.** As retenções abaixo são valores/propostas registrados no código e nos documentos; execução em ambiente real e decisão formal do fundador continuam pendentes.

| Classe / evento | Entrada e finalidade documentadas | Retenção / remoção documentada | Evidência existente | Lacuna que continua aberta |
| --- | --- | --- | --- | --- |
| Nascimento e emoji do perfil infantil | Informados pelo responsável; personalização e faixa etária | Nascimento mantido enquanto ativo; remoção o define como `NULL`; encerramento etário aos 13 anos remove a data. Emoji removido com o perfil. | `docs/family-profile-foundation-beta.md`; migrações 053 e 061; testes de ciclo de vida e perfil | Decisão fundamentada do fundador sobre necessidade da data completa, prazo e exceções; ensaio real de exclusão e restauração. Feature permanece desligada. |
| Evidência de consentimento | Versão e hash separados, sem copiar nascimento/emoji | Durante a conta e até cinco anos após encerramento, conforme decisão interna do fundador em 30/12/2026 | Migração 128; registro PRIV-04 em `docs/decisions/FC-DEC-2026-11-03-governanca-juridica-produto.md` | Decisão interna aprovada; prazo não é regra geral da lei. Execução do vencimento, eliminação e restauração seguem sem prova. |
| Avisos internos de perfil | Criação, correção, remoção e ciclo etário; avisos novos minimizados | Avisos de alteração expiram em 12 meses; eventos etários novos guardam somente canal/evento | Migrações 063/127; `docs/child-profile-dataflow-audit-2026-11-09.md` | Mensagens antigas podem conter emoji; inventariar e decidir retenção/descarte sem apagar logs indiscriminadamente. |
| Contestação de responsabilidade | Referência opaca e decisão com acesso restrito | Referência expira em até 30 dias após decisão, com remoção idempotente preparada | `docs/family-profile-foundation-beta.md`; migração 129 e worker correspondente | Exceções, operação habilitada e prazo dependem de decisão documentada do fundador. Acesso emergencial com dupla autorização permanece indisponível sem segunda pessoa. |
| Segmentação/marketing familiar | Faixa derivada para seleção interna, sob consentimento separado | Contrato de saída bloqueia nascimento, emoji, IDs e faixa etária; nenhum dispatcher está ativado | `docs/child-profile-dataflow-audit-2026-11-09.md`; contratos e testes sintéticos de consentimento | Decisão documentada do fundador sobre finalidade/base legal e comprovação ponta a ponta com fornecedor homologado continuam pendentes. |
| Cópias de backup | Dados podem permanecer em cópias operacionais | Documentação de produto propõe expiração em até 30 dias | `docs/family-profile-foundation-beta.md`; `docs/recovery-activation-runbook.md` | Não há prova de expiração real, retenção imutável ou restauração sem ressuscitar remoções; requisitos 57/59 seguem pendentes/parciais. |
| Encerramento e exclusão da conta | Inventário por categoria para decisão do fundador | Execução de purga e exclusão automática continuam bloqueadas | `docs/privacy-deletion-beta.md`; testes sintéticos de retenção/encerramento | O fundador deve decidir a retenção por classe e aprovar documentos; purga observada e prova de eliminação externa continuam pendentes antes de afirmar exclusão. |

Referências primárias consolidadas: `docs/family-profile-foundation-beta.md`, `docs/child-profile-dataflow-audit-2026-11-09.md`, `docs/privacy-deletion-beta.md` e `docs/recovery-activation-runbook.md`. A consolidação não altera os estados dos requisitos 26, 27, 28, 31, 32 e 33, nem preenche `evidenceReference` ou `approvalReference` no gate.

## Questões de decisão do fundador

| Portão | Decisão que o fundador deve registrar | Prova que precisa existir |
| --- | --- | --- |
| PRIV-01 | **Decisão interna do fundador registrada em 30/12/2026:** manter data de nascimento completa, limitada ao cálculo de idade em meses, faixa de ofertas e encerramento aos 13 anos; emoji apenas para identificação visual interna. A alternativa de faixa informada foi considerada. | Justificativa, riscos e salvaguardas registrados em `docs/decisions/FC-DEC-2026-11-03-governanca-juridica-produto.md`. Prova de coleta, eliminação, backup e funcionamento real permanece pendente; a feature continua desligada. |
| PRIV-02 | **Decisão interna do fundador registrada em 30/12/2026:** consentimento específico, destacado e versionado do responsável para o perfil infantil; consentimento opcional separado para marketing familiar; sem envio de atributos infantis ou faixa etária ao fornecedor de e-mail. | Registro de decisão em `docs/decisions/FC-DEC-2026-11-03-governanca-juridica-produto.md`. A avaliação de melhor interesse/necessidade (PRIV-01), justificativa de retenção e provas externas permanecem abertas. |
| PRIV-03 | Aprovar forma de comprovar autoridade do responsável, contestação de vínculo e uso excepcional por suporte, sem copiar documento infantil rotineiramente. | Protocolo de verificação/contestação, RBAC, dupla autorização, evidência de teste de abuso |
| PRIV-04 | O fundador já aprovou até cinco anos para a versão/hash da evidência de consentimento após encerramento. Ainda deve decidir os demais prazos por classe (cadastro, data ativa, correções, avisos e backup; o plano propõe expiração de backup em até 30 dias). | Mapa de retenção e descarte, justificativas por finalidade, prova de restauração sem ressuscitar dado removido e exceções concretas |
| PRIV-05 | Revisar consentimento, política, telas, direitos de correção/remoção e mudanças relevantes de termos, em linguagem clara para responsáveis. | Versões finais assinadas, trilha de aceite e retirada e amostras de comunicação, sem ativar envio |
| PRIV-06 | Aprovar ou vetar sinais por faixa para parceiros e ações de marketing; confirmar que nenhum identificador infantil ou data completa sai no payload. | Contrato de minimização, testes de saída e política de parceiro aprovada |
| PRIV-07 | Aprovar resposta a incidentes com dados infantis e registro de acesso excepcional, incluindo comunicação às pessoas e ANPD quando critérios legais se aplicarem. | Plano de resposta, registro mínimo, responsáveis e procedimento para análise de notificação |

**Base normativa de referência, sem substituir aconselhamento jurídico:** a ANPD publicou o [Enunciado CD/ANPD nº 1/2023](https://www.gov.br/anpd/pt-br/assuntos/noticias/anpd-divulga-enunciado-sobre-o-tratamento-de-dados-pessoais-de-criancas-e-adolescentes). Ele admite análise das hipóteses legais dos arts. 7º ou 11 da LGPD, mas condiciona o tratamento à prevalência do **melhor interesse da criança e do adolescente** no caso concreto. O [regulamento da ANPD sobre comunicação de incidentes](https://www.gov.br/anpd/pt-br/assuntos/noticias/anpd-aprova-o-regulamento-de-comunicacao-de-incidente-de-seguranca) é referência para preparar análise de incidentes; não pressupõe que todo incidente exija comunicação automática.

## O que o Codex pode entregar sem autorização adicional

1. **Inventário negativo e positivo de fluxo:** partir das rotas de cadastro e perfil, mapear entradas, persistência, logs, analytics, notificações, exclusão e backup para confirmar que dados infantis não escapam para provedores; sem ligar a feature.
2. **Testes sintéticos:** perfis múltiplos isolados, menor privilégio, acesso de entregador/admin negado, remoção de último perfil, concorrência, versão de aceite, ausência de data em eventos, relatórios e marketing; validar desligamento por padrão.
3. **Pacote de prova:** tabela `caminho → finalidade → risco → teste → resultado → pendência`, sem dados de crianças reais ou screenshots com dados pessoais.
4. **Diferenças de minutas:** preparar comparação das políticas legadas e da PR jurídica #227 para decisão do fundador; o assistente não publica versão final nem declara conformidade.

## Critério de saída: NÃO automarcável

Cada portão PRIV-01…07 exige análise e registro datado do fundador, com versão, justificativa, risco residual e decisão; o assistente pode preparar o material, mas não aprovar em nome do fundador. A tabela de inventário já existente é evidência técnica, não aprovação. A decisão documental não liga a feature: qualquer ativação continua uma decisão separada e permanece bloqueada enquanto faltarem controles técnicos, provas externas ou salvaguardas independentes.

**Estado:** nenhum requisito é promovido por este ajuste. Os perfis infantis continuam desligados. Não se afirma parecer profissional nem conformidade certificada. Controles que realmente exigem segunda pessoa, fornecedor ou execução real permanecem pendentes.
