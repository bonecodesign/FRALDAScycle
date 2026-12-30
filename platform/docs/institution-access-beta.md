# Autoridade do representante institucional no beta

## Evidência mínima de ativação

No piloto, a mudança de `under_review` para `active` exige três conferências explícitas e três referências auditáveis distintas: documentos, representante e capacidade. As referências ficam em `institution_activation_reviews`; documentos brutos e suas chaves não são copiados para a auditoria. O evento de auditoria registra somente que as referências foram conservadas. Esse preparo não valida identidade nem capacidade reais e não autoriza ativação sem conferência humana.

Somente platform/. Cadastro institucional e conta do representante são registros separados; submitted_by_user_id não concede autoridade automaticamente. Administrador autorizado indica a conta cujo e-mail verificado corresponde ao representante cadastrado. Indicação fica pendente, o titular aceita na plataforma, e administrador confere explicitamente a autoridade com justificativa. Não é permitido conferir/conceder representação a si próprio. Nenhum e-mail ou documento real é enviado/consultado neste lote.

Vínculo possui versão, histórico privado, aceite e identificação da conferência. Repetição concorrente conserva o registro; versão superada conflita. Revogação remove a elegibilidade. Elegibilidade exige instituição ativa, vínculo verified e correspondência atual da conta/e-mail. Estado institucional suspenso/expirado impede autoridade mesmo se o histórico da conferência permanece. Consultas são auditadas e sem cache; outros usuários não consultam o vínculo.

Mudança de estado institucional agora confere o estado esperado e o grafo permitido dentro da trava do banco. Revisões simultâneas não ativam uma instituição a partir de uma leitura anterior já invalidada por rejeição/suspensão. Grafo existente preservado.

Configurações abre Representação institucional; titular aceita o vínculo. Conta administrativa indica/confere/revoga pela tela, com permissão na API. Fluxo de recebimento e logística de doação ainda não ligados a essa autoridade; não se declara repasse habilitado. O próximo lote pode usar verifiedInstitutionRepresentative para conferir a parte institucional sem presumir autorização pelo cadastro.

Local: três testes novos e quatro institucionais existentes, sintaxe 109 e diff aprovados. CI preparado para migração 029, mudança de estado concorrente, convite/aceite/conferência/revogação/idempotência/permissões em PostgreSQL; Chrome para aceite e conferência via Space/Tab/Enter e quatro larguras. CI do commit b58cadd aprovado: 278 testes, 83 verificações e sintaxe 109. PostgreSQL executou as migrações e os casos de estado/autoridade; Chrome 154 executou aceite e conferência via Space/Tab/Enter em 320/375/768/1280 pixels, sem overflow ou campos sem rótulo nos formulários inspecionados. Evidência: job 111813035041. E-mail verificado, instituição/documento e identidade são fixtures exclusivamente fictícias; não comprovam conferência humana/documental real. Não registram teste humano, leitor de tela/dispositivos.

## Reconciliação das quatro tarefas do gate — 30/12/2026

A evidência de software já existente é sintética. Ela não confirma a identidade de uma instituição, a capacidade para receber doações nem a retirada física.

| Tarefa do gate | Estado verificável | Fonte / ação restante |
| --- | --- | --- |
| `select-one-or-two-bh-institutions` | Pendente — decisão/contato humano | Nenhuma instituição foi selecionada ou contatada nesta homologação. |
| `verify-documents-and-representative` | Pendente — validação humana privada | O beta implementa os controles e referências separadas; documentos e representante reais não foram conferidos. |
| `verify-receiving-capacity` | Pendente — confirmação institucional | O beta implementa pausa/retomada; espaço, equipe, horário e capacidade reais não foram confirmados. |
| `reuse-synthetic-donation-flow-evidence` | Prova técnica sintética existente para reaproveitar; **não** relatório de retirada real | `docs/donation-beta.md`, `docs/fc352-institution-receipt-safe-denial.md` e CI registrado: atores e comprovantes fictícios exercitam o fluxo e a negação segura. Não repetir a suíte para aparentar retirada física nem tratar fixture como documento de uma instituição. |

A alteração apenas classifica a evidência existente. Não preenche as referências obrigatórias `institution-document-review`, `representative-acceptance`, `capacity-report` ou `pickup-rehearsal-report`, não ativa instituição e não promove o requisito 62. Revisão de documentos e identidades deve permanecer em canal privado autorizado.

Matriz 8/70 = 11,43%; item 18 parcial por autoridade preparada, confirmação/repasse institucional pendentes. Retenção/capacidade humana, mídia/fornecedor e produção bloqueados; item 12 standby e termos reais rascunhos.
