# FC-311 — Preparação segura da homologação humana BH

O piloto BH continua **NO-GO**. A matriz formal tem **48/70** requisitos comprovados e a pré-validação técnica cobre **18/21** itens. A sessão humana permanece **não executada**, sem aceites nem identificação de participantes neste arquivo.

A [reexecução de 22/12](pilot-technical-recheck-2026-12-22.md) comprovou tecnicamente a jornada de publicação, busca e negociação e a navegação por teclado. Não repetir esses testes para atualizar o percentual. Na sessão de acessibilidade, observar como as pessoas percorrem a jornada real com tecnologia assistiva.

## Para que serve

O [registro de preparação](../config/pilot-human-session-preparation.v1.json) espelha **os três itens pendentes** do [preflight oficial](../config/pilot-technical-preflight.v1.json). O [validador](../tools/pilot-human-session-preparation.mjs) recusa alegações de execução humana, referências privadas, alterações de política, papéis de rollback aceitos ou qualquer aprovação de lançamento. Isso impede que um checklist pronto seja confundido com evidência concluída.

Na pasta platform/, executar somente a validação de **preparação**:

~~~sh
node tools/pilot-human-session-preparation.mjs
node --test tests/pilot-human-session-preparation.test.mjs
~~~

Uma saída valid:true prova apenas que o roteiro público está completo, **nunca** que alguém testou dispositivos, leitores de tela ou rollback. Não há agendamento automático, criação de contas reais nem integração a serviços.

## Roteiro de campo (10 tarefas em três itens)

| Evidência oficial | Tarefas a executar presencialmente ou com observação humana verificável | O que registrar no cofre de evidências privado |
| --- | --- | --- |
| device-matrix | Identificar e usar **dispositivos físicos**, não confundir emulação com aparelho; retrato/paisagem; foco, zoom e usabilidade | Tipo de dispositivo não identificável, sistema/navegador/versões, orientação, resultados e limites não testados |
| screen-reader-check | Identificar tecnologia assistiva e versão; observar cadastro, busca, publicação, erros e estados; verificar bloqueio de chat e suporte | Avaliação por pessoa, equipamento, leitor de tela, tarefas, falhas com severidade e aceite privado |
| rollback-owner | Nomear titular, substituto e observador **distintos**; receber aceites privados; ensaiar três incidentes sintéticos; comprovar segregação de pausa, retomada e recuperação | Referências privadas dos aceites, autenticação, versão do runbook, resultados de exercícios e decisão assinada fora do GitHub |

Usar apenas mídia sintética em ambiente autorizado. Quando faltar equipamento, tecnologia assistiva, pessoa ou condição para executar uma tarefa, registrar **não executado** e a limitação no ambiente privado. Preservar as provas técnicas já obtidas.

Em cada dispositivo, aproveitar a mesma sessão para registrar separadamente as três tarefas de uso físico e as três de leitor de tela. As quatro tarefas de recuperação exigem os responsáveis e o observador definidos no [roteiro de homologação](pilot-bh-human-homologation.md).

## Reconciliação das cinco tarefas do gate — 30/12/2026

A correspondência abaixo usa o preflight atual (18/21) e a reexecução técnica de 22/12. Reutilize as duas evidências técnicas existentes; não rode novamente a publicação/busca ou o percurso por teclado apenas para atualizar o número. Evidência técnica reaproveitada não satisfaz a sessão humana nem aprova a área.

| Tarefa do gate | Estado verificável | Fonte / ação restante |
| --- | --- | --- |
| `reuse-publish-search-negotiate-evidence` | Evidência técnica existente | `docs/pilot-technical-recheck-2026-12-22.md`; jornada sintética publicada, localizada e negociada/iniciada por comprador fictício distinto. Reutilizar o registro. |
| `reuse-keyboard-check-evidence` | Evidência técnica existente | `docs/pilot-technical-recheck-2026-12-22.md`; oito etapas por teclado no Chromium. Reutilizar o registro; não confundir com teste de leitor de tela. |
| `complete-physical-device-matrix` | Pendente — humano | Executar o roteiro em Android/Chrome/TalkBack, iPhone/Safari/VoiceOver e Windows/Chrome ou Edge/NVDA com aparelhos físicos e observação autorizada. |
| `complete-screen-reader-check` | Pendente — humano | Observação por avaliador independente e pessoa usuária de tecnologia assistiva; registrar resultados e achados no cofre privado. |
| `complete-rollback-owner` | Pendente — nomeações e exercício humano | Nomear e obter aceite privado do responsável técnico, substituto e observador independentes; realizar ensaio supervisionado de três incidentes sintéticos. |

A atualização troca os dois nomes de tarefas técnicas já satisfeitas para ações explícitas de **reutilização da evidência**; não aumenta a cobertura 18/21, não preenche evidências humanas, não altera a matriz 48/70 e não altera `humanValidationComplete=false` ou `launchAuthorized=false`.

## Integridade do aceite

1. **Antes da sessão:** confirmar commit exato, ambiente isolado, testes com dados sintéticos, acessibilidade e autorização para usar exclusivamente os dispositivos de teste. O arquivo público não deve conter nomes civis, CPF, telefones, e-mails, tokens, URL de acesso privativo, gravações ou prova identificável.
2. **Durante a sessão:** cada resultado deve ter observação real, instante, técnica/dispositivo, identificador de evidência privado, responsável pela decisão e severidade de achados. Apenas rótulos de tarefas não constituem evidência.
3. **Depois da sessão:** responsáveis independentes analisam achados e aceites, revisam LGPD/segurança, assinam a decisão no sistema de evidências de acesso restrito. Nunca adicionar aceites pessoais ao Git público.
4. **Critério de bloqueio:** falha grave, não execução, ausência de observador ou de substituto, fornecedor não homologado ou dúvida sobre o resultado mantém **NO-GO**. Os scripts de preparação não validam identidade nem provam presença humana.
5. **Promover evidência:** somente após revisão externa e uma mudança futura separada, autorizada e fundamentada do preflight. **Não reescrever o registro histórico da rodada anterior**. Homologação humana isolada também não autoriza pagamento, logística, produção ou lançamento.

## Próximo trabalho condicionado a pessoas e fornecedores

- **H1 (qualidade):** sessão humana real com leitor de tela e dispositivos; documentar falhas em repositório privado, corrigir em PR própria e repetir os cenários afetados.
- **H2 (recuperação):** nomeação/aceite de titular, substituto e observador, seguida dos exercícios supervisionados de rollback.
- **Mídia em produção:** manter a integração externa bloqueada até haver homologação própria. O ensaio local com foto sintética permanece registrado.
- **Portões externos:** serviços financeiros/logísticos, revisão jurídica/LGPD e segurança permanecem separados. O piloto BH continua NO-GO.

Este pacote serve para **não repetir a implementação já pronta** e para evitar a promoção de cenários que ainda não foram observados por pessoas.
