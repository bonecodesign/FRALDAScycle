# Monitoramento e alertas — preparação anterior à ativação

O contrato `evaluateInfrastructureAlerts` classifica leituras já coletadas segundo os limites aprovados no plano de infraestrutura. Ele não coleta métricas, não envia mensagens e não conecta um fornecedor.

São avaliados CPU, memória, disco, taxa de erros da API, latência comum, idade do backup, validade do certificado e indisponibilidade. Os limites de atenção e crítico permanecem centralizados em `infrastructureAlertThresholds`.

A idade do backup em horas gera atenção quando ultrapassa 60 minutos (conforme `recovery-objectives.v1.json` e seção 6 de `infrastructure-production-plan.md`), inclusive um milissegundo após esse limite. O antigo limite de 12 horas para idade isolada continua como escalonamento crítico adicional; não é condição para esperar antes de investigar nem substitui o escalonamento imediato de falha de recuperação/RPO comprometido previsto no runbook. Idade de backup não comprova RPO, e o contrato não configura agendamento, entrega de alerta ou monitoramento real.

Uma leitura só pode retornar `ok` quando contém as oito métricas, possui valores não negativos e foi observada nos últimos cinco minutos. Campo ausente, valor inválido, horário futuro ou leitura antiga produz `unknown`; portanto, ausência de telemetria nunca é convertida em saúde presumida. Alertas de atenção ou críticos também impedem `launchHealthy`.

Mesmo uma leitura local completa e saudável não autoriza lançamento. Antes da ativação real ainda são necessários: coletor no ambiente homologado, retenção aprovada, canal oficial de alerta, destinatários e escalonamento aceitos, teste humano de recebimento e prova de que dados pessoais e segredos não são exportados.

Validação sintética: `tests/infrastructure-alerts.test.mjs`. Os cenários não representam métricas de produção.

Durante a regressão remota deste pacote, a prova PostgreSQL de backup e restauração passou, mas a etapa posterior de navegador revelou seleção instável na lista de doações: o ensaio acionava o primeiro botão mesmo quando havia várias operações. Os botões agora expõem somente identificadores técnicos de transação/remessa em `data-*`, e o ensaio seleciona a remessa exata criada pelo cenário. Nenhum contato, endereço ou documento é colocado nesses atributos.
