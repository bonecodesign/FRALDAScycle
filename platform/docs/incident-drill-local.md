# Ensaio local de resposta a incidentes — requisito 56

Este roteiro prepara uma sessão interna com dados fictícios. Sua existência não comprova que o ensaio humano ocorreu, nem autoriza operação real.

## Estrutura de responsabilidade aprovada

O modelo interno mínimo foi aprovado em 29 de outubro de 2026 e está registrado em `docs/decisions/FC-DEC-2026-10-29-responsaveis-incidentes.md`: fundador na triagem e decisão final, responsável técnico pela contenção e recuperação, substituto técnico e observador independente. As quatro funções não podem ser acumuladas na sessão validada. O exercício deve ocorrer antes do piloto e, depois, a cada seis meses, com execução extraordinária após mudanças materiais ou incidentes altos/críticos. Nomes, aceites e exercício humano continuam pendentes.

Na fase inicial, a retomada exige proposta do nível 3, revisão independente do nível 4 e autorização final do fundador nível 5, com confirmação reforçada individual. A futura autonomia do responsável técnico permanece inativa até dois exercícios humanos aprovados, 90 dias de piloto sem incidente crítico e decisão formal do fundador. A autonomia volta a ser suspensa diante dos gatilhos definidos na decisão operacional.

Na fase madura, o fundador é avisado imediatamente sobre incidente crítico, em até duas horas sobre incidente alto e por relatório em até 24 horas sobre incidente médio ou baixo. Incidente crítico suspende a autonomia técnica e restaura a aprovação conjunta.

O canal crítico previsto é painel interno, e-mail e WhatsApp oficial. No WhatsApp, um botão pode iniciar bloqueio preventivo; qualquer retomada abre a área autenticada da FraldaCycle e exige segundo fator e as aprovações vigentes. Texto livre nunca autoriza ação operacional. Até a contratação e homologação do canal oficial, o WhatsApp permanece inativo.

O painel técnico `/admin/operations` já registra incidentes, atribuição, contenção, monitoramento, resolução e histórico. Também pausa separadamente novas cobranças, reembolsos e preparação de repasses, sem editar saldo ou executar transferência. A sequência local de três aprovações e o segundo fator por e-mail sintético estão implementados; a homologação humana, a entrega real de e-mail e o WhatsApp permanecem pendentes.

## Reconciliação do gate de comunicações/incidentes — 30/12/2026

O contrato técnico já preparado não equivale a evidência operacional. Reaproveitar as provas existentes abaixo e manter pendentes somente os itens que exigem canal, pessoas ou observação reais.

| Tarefa do gate | Evidência técnica existente para reaproveitar | O que continua pendente para o aceite |
| --- | --- | --- |
| `verify-official-email-channel` | Fila interna minimizada, destinatários elegíveis e adaptador externo inativo; PR #575: 13 templates mínimos e probe sandbox aprovado. Em 01/01/2027, Brevo Free com 2FA aceitou uma requisição sintética sem envio (job privado 3/3, evidência sanitizada em issue #339, comentário 8292569210). Chave temporária revogada na Brevo; exclusão residual de segredos no GitHub não confirmada. | Domínio/remetente oficiais autenticados, autorização e entrega efetiva de mensagem de teste, relatório de entrega e eventos; validar privacidade e comportamento ponta a ponta. Sandbox não prova entrega externa nem segundo fator real. |
| `staff-support-shifts` | Fila e prévia interna de suporte; o manifesto FC-353 e o estado do requisito 51 registram explicitamente que não há equipe, escala ou SLA externos. | Pessoas designadas, turnos, cobertura, escalonamento e aceites privados; nenhum plantão foi presumido. |
| `appoint-independent-incident-roles` | Modelo aprovado e fluxo técnico de atribuição/segregação, segundo fator e retomada 3→4→5; testes sintéticos e PostgreSQL já referenciados no estado do requisito 56. | Indicar titular técnico, substituto e observador distintos; obter aceite pessoal e disponibilidade em registro privado. O fundador conserva triagem/decisão final. |
| `run-observed-incident-drill` | Contrato, runner, envelope de evidência e signoff sintéticos já testam contenção, aprovação conjunta e rollback. | Realizar sessão observada com os três cenários obrigatórios, papéis aceitos e registro privado; os testes automatizados não satisfazem esse item. |

Resultado da reconciliação: evidência de implementação reutilizável; **nenhuma das quatro evidências do gate** (`channel-delivery-report`, `staffing-and-shift-acceptance`, `role-acceptances`, `incident-drill-report`) é promovida por esta tabela. Não altera estados formais dos requisitos 49, 51 e 56, nem autoriza canal externo, pessoas ou exercício. Sem mudança no NO-GO.

## Preparação

Registre, antes da sessão, a versão do código, ambiente isolado, horário de início, pessoa responsável pela triagem, responsável técnico por interrupção e rollback, substituto e canal interno de acionamento. Os papéis precisam ser aceitos pelos participantes; deixe o campo pendente enquanto isso não ocorrer. Use apenas contas, pedidos e identificadores sintéticos.

## Cenários obrigatórios

O exercício abrange três cenários independentes: falha de pagamento com suspeita de cobrança, exposição simulada de dados e falha crítica de entrega. Cada cenário gera evidência e decisão próprias. Nenhum deles pode acionar transação, comunicação, fornecedor, entregador ou usuário real.

### Cenário 1: compra indisponível e suspeita de falha de cobrança

1. Simule uma falha que impeça um comprador fictício de concluir uma compra. Registre rota, horário, identificador sintético, impacto percebido e como reproduzir, sem senha, token, documento ou conteúdo pessoal.
2. Classifique o incidente. Qualquer exposição, acesso indevido, cobrança ou comunicação externa inesperada, ou perda de integridade é crítico e interrompe a sessão. Bloqueio de jornada essencial é alto. Dificuldade com alternativa segura é médio; defeito visual sem impedir tarefa é baixo.
3. Em ambiente isolado, use o controle administrativo de operações para pausar `payments` se houver suspeita de cobrança incorreta, ou `global` se o impacto não puder ser delimitado. Registre justificativa, confirmação, horário, domínio, versão do estado e evento de auditoria `operations.paused`. Não dispare pagamentos reais.
4. Confirme que a criação de novas intenções de pagamento recebe bloqueio, enquanto consulta, suporte e tratamento seguro das operações existentes continuam disponíveis. Se o bloqueio falhar, mantenha a sessão interrompida e registre o defeito.
5. Registre quem foi acionado, horário, hipótese, decisão de contenção, evidência preservada e critério objetivo para recuperação. Para possível incidente de dados pessoais, encaminhe avaliação de comunicação a titulares e autoridades ao responsável de privacidade/jurídico; não presuma prazo ou obrigação sem análise aplicável.
6. Após corrigir a causa em ambiente isolado, registre quem autorizou a retomada. Use o controle administrativo para retomar o domínio, com justificativa e confirmação, e verifique auditoria `operations.resumed`, disponibilidade da jornada fictícia e ausência de cobrança externa.

### Cenário 2: exposição simulada de dados

1. Use somente um registro fictício sem nome, contato, documento, nascimento, credencial ou segredo real.
2. Pause o domínio afetado, preserve referência e hash da evidência e confirme que novas operações de risco foram bloqueadas.
3. Registre o acionamento simulado de privacidade/jurídico e a necessidade de avaliar titulares e autoridades, sem presumir obrigação, prazo aplicável ou enviar comunicação.
4. Retome apenas após confirmar contenção, remoção do acesso indevido sintético e ausência de cópias desnecessárias.

### Cenário 3: falha crítica de entrega

1. Simule indisponibilidade do parceiro externo sem chamar sua API e sem designar pessoa real.
2. Pause novos compromissos logísticos e confirme que acompanhamento, suporte e pagamentos já devidos continuam disponíveis.
3. Verifique o caminho seguro para entregador elegível da própria plataforma usando somente identidades sintéticas; o exercício não cria entrega real.
4. Retome apenas após a sonda logística sintética passar; se a verificação posterior falhar, reaplique a pausa e registre o rollback.

## Registro da execução

### Retomada com aprovação conjunta

A retomada operacional começa com proposta autenticada de nível 3, seguida de revisão independente de nível 4 e autorização final de nível 5. As três contas são distintas e cada etapa consome sua própria confirmação por senha e código de e-mail. Proposta e revisão não alteram o estado pausado; ausência, recusa ou conflito de versão bloqueiam a retomada. O observador independente não opera os controles. A escala real e a composição dos papéis no exercício precisam de validação humana prévia.

As funções de responsável técnico, substituto técnico e observador independente são nomeadas pelo fundador com autenticação reforçada. Cada função exige uma pessoa distinta e só fica ativa após aceite pessoal, também com senha e código por e-mail. Nenhuma pessoa é preenchida automaticamente.

O adaptador futuro da Meta WhatsApp Cloud API permanece desligado por padrão. O template crítico contém somente a referência do incidente e um link sem credenciais para o painel. Mensagens de texto recebidas nunca pausam, retomam, aprovam ou rejeitam operações. Mesmo após abrir o link, a decisão exige sessão autenticada, solicitação ainda pendente, senha e código por e-mail no painel.

Ao registrar incidente crítico, o banco cria automaticamente avisos de e-mail somente para o fundador e para as funções de resposta já aceitas, desde que tenham e-mail verificado. O payload contém referência, severidade, domínio e caminho do painel, nunca o resumo potencialmente sensível. A fila não comprova entrega externa.

O registro pode ser validado localmente por `localIncidentDrill` em `packages/contracts/incident-drill.js`. O contrato exige ambiente isolado, dados exclusivamente sintéticos, três papéis definidos, classificação, evidência versionada de pausa, autorização e critério de retomada. Campos com nomes associados a senha, segredo, token, cookie ou documento são recusados para reduzir a captura acidental de dados sensíveis. Essa validação prepara o formulário do exercício; ela não substitui a sessão humana.

O executor `runSyntheticIncidentDrill` em `apps/api/incident-drill-runner.js` encadeia a prova técnica sem efeitos externos. Ele pausa o domínio, confirma o bloqueio de novos compromissos e exige sondas separadas para continuidade segura e recuperação. **Não utiliza a ação direta `resume`**, que o controle operacional proíbe. Em vez disso, exige três identidades independentes — solicitante nível 3, revisor nível 4 e fundador nível 5 —, três confirmações distintas e as interfaces `proposeResume`, `reviewResume` e `decideResume` do serviço. O retorno precisa comprovar revisão intermediária, autorização final e domínio efetivamente retomado. Proposta inválida, recusa, conflito de versão e ausência de qualquer aprovação deixam o domínio pausado. Se a verificação pós-retomada falhar, o executor reaplica automaticamente a pausa. A classificação e os campos de evidência são validados **antes** da alteração de estado; o registro associa a autorização ao identificador do fundador usado na decisão.

Nos testes automatizados, identidades, grants e controles são inteiramente sintéticos, com repositório simulado; portanto, a execução **não comprova** segundo fator real, aceite humano, segregação de pessoas reais nem os serviços externos. Não usar grants reais nem executar o ensaio contra produção. O registro acrescenta explicitamente que nenhum fornecedor, pagamento, usuário ou mensagem real foi acionado.

Depois do ensaio, `createIncidentDrillEvidence` em `apps/api/incident-drill-evidence.js` pode empacotar o registro validado com um resumo SHA-256 determinístico. `verifyIncidentDrillEvidence` detecta alteração posterior do conteúdo. O envelope declara seus próprios limites: é evidência técnica local e não comprova sessão humana, go-live ou operação externa. Na sessão real, preserve também participantes, observação e aceite pelos canais internos aprovados; o hash não substitui esses registros.

`assessIncidentDrillSignoff` em `apps/api/incident-drill-signoff.js` mantém esse limite verificável. O exercício humano só fica `complete` quando há evidência técnica íntegra, aceite individual e datado para triagem, responsável técnico e substituto, observador independente e decisão formal. Papéis acumulados, observação ausente, evidência alterada ou achado alto/crítico aberto impedem uma decisão `passed`. O aceite de triagem deve identificar o fundador; a referência da decisão final e da autorização da retomada na evidência deve coincidir com esse aceite. Esta verificação é estrutural, não autenticação. O resultado `complete` avalia o registro individual de um cenário: os três cenários obrigatórios devem ser comprovados separadamente antes de considerar o exercício completo. Mesmo completo, o resultado retorna `launchAuthorized: false`: o lançamento possui portão próprio e não é autorizado pelo ensaio.

| Campo | Resultado da sessão |
| --- | --- |
| Versão, ambiente e horário | Pendente |
| Triagem e aceite do responsável | Pendente |
| Interrupção/rollback e substituto | Pendente |
| Três cenários, impactos e classificações | Pendente |
| Pausa, versão e auditoria | Pendente |
| Suporte às operações existentes | Pendente |
| Privacidade/jurídico acionados, se aplicável | Pendente |
| Critério, autorização e prova da retomada | Pendente |
| Achados, responsável e prazo | Pendente |

Os testes `tests/incident-drill-contract.test.mjs`, `tests/incident-drill-runner.test.mjs`, `tests/incident-drill-evidence.test.mjs`, `tests/incident-drill-signoff.test.mjs`, `tests/operational-control.test.mjs` e `tests/operational-control-postgres.test.mjs` verificam o registro, a integridade da evidência, o bloqueio de falso encerramento, a contenção, a retomada e o rollback seguro. A conclusão do requisito exige responsáveis aceitos, exercício observado e registros reais da sessão interna.

## Cronologia obrigatória no aceite do exercício — 07/11/2026

A avaliação local `assessIncidentDrillSignoff` passa a exigir ordem temporal coerente **com a evidência técnica cujo hash foi validado**:

- Os três responsáveis devem registrar aceite **até o início** do ensaio técnico (`acceptedAt <= startedAt`).
- O observador independente só pode registrar observação **após a recuperação** do domínio (`observedAt >= recovery.recoveredAt`).
- A decisão formal não pode anteceder a observação (`decidedAt >= observedAt`).

Qualquer violação deixa o relatório `pending`, sem autorizar lançamento. As datas devem continuar válidas e não futuras na avaliação. Regressões sintéticas verificam datas fora de ordem e os limites inclusivos.

Essas regras verificam **consistência temporal**, não autenticidade de pessoas, assinatura eletrônica, presença do observador ou realização de sessão humana. Aceites efetivos, nomeação, ensaio observado e documentação real continuam obrigatórios. O requisito 56 segue **parcial**.
