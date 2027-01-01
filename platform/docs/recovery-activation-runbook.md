# Recuperação e backup — portão de ativação

## Objetivos técnicos do piloto

O manifesto `config/recovery-objectives.v1.json` fixa como alvo inicial: backup a cada 60 minutos, RPO de 60 minutos, RTO de 240 minutos, retenção imutável de 30 dias e ensaio de restauração a cada 30 dias. São objetivos de engenharia para dimensionar a futura contratação, não evidência de que a infraestrutura externa já os cumpre.

`npm run governance:recovery` falha se as metas forem enfraquecidas além dos limites aceitos, se surgirem campos não previstos ou se o arquivo declarar produção pronta antes da homologação. O manifesto não armazena endpoint, credencial, nome de bucket, chave KMS ou identidade humana.

## Procedimento de homologação externa

1. Provisionar armazenamento privado com versionamento, KMS e retenção imutável.
2. Provisionar o cofre e conceder ao serviço de backup somente as chaves do manifesto `secret-access.v1.json`.
3. Aprovar identidades nominais de operação e acesso emergencial, sem contas compartilhadas.
4. Agendar backup e alertar atraso superior ao intervalo de 60 minutos.
5. Publicar dump e checksum pelas rotinas existentes, sem reutilizar nomes e sem sobrescrever objetos.
6. Restaurar em banco isolado, executar migrações e comparar tabelas, sequências e checksums.
7. Medir perda máxima recuperável e tempo total; somente aceitar se RPO ≤ 60 minutos e RTO ≤ 240 minutos.
8. Registrar evidência sem URL privada, credenciais ou conteúdo do banco e agendar novo ensaio em até 30 dias.

## FC-337 — transporte seguro também para dump e restore (21/11/2026)

O backend da API já possuía TLS estruturado com validação de certificado (PR #336), mas os utilitários **separados** `pg_dump`/`pg_restore` ainda aceitavam conexões remotas sem `sslmode` explícito ou com modos `require`, `prefer`, `verify-ca` e `disable`. No libpq, `prefer` pode recorrer a conexão sem criptografia, enquanto `require` não verifica a identidade do servidor.

Agora `database/recovery.js` exige `sslmode=verify-full` na URL **somente para hosts remotos**, tanto para backup quanto para restauração. O cliente `libpq` deve receber a CA do projeto por configuração privada `PGSSLROOTCERT` (arquivo montado no backend protegido ou localização padrão confiável). Sem CA confiável, hostname e cadeia válidos, a conexão deve falhar, nunca reduzir a exigência. **Não guardar CA junto com segredos**, credenciais ou dumps no Git público. O certificado de CA não é senha, mas sua distribuição e atualização precisam ser controladas.

A restauração remota continua exigindo **também** `CONFIRM_DATABASE_RESTORE=RESTORE`, destino separado e `CONFIRM_REMOTE_RESTORE_TARGET` com `host:porta/banco`. Isso **não autoriza** restaurar sobre o Supabase-BR: `pg_restore --clean` é potencialmente destrutivo. Manter o destino remoto isolado até autorização humana e prova de backup/rollback. Os testes PostgreSQL descartáveis em loopback continuam funcionando sem TLS.

**Evidência real somente leitura (21/11/2026 às 22:50 UTC):** consulta no projeto de homologação `urbrtnenrsjvgqjhfhdj` retornou `pg_settings.ssl=on`, versão mínima `TLSv1.2` e `pg_stat_ssl` da **sessão do conector** com `ssl=true` e `TLSv1.3`. Isto **não valida** a sessão da API FraldaCycle, imposição geral de SSL, certificados do backend, a rede de origem, `pg_dump` remoto ou backups realizados. O endpoint PostgreSQL direto pode exigir IPv6, e a homologação precisa escolher o host real da tela **Connect** do projeto, sem adivinhá-lo.

**Limitação do ambiente de execução desta inspeção:** tentativa não autenticada de testar o handshake TLS diretamente de um contêiner externo falhou ainda na resolução DNS; não se deve tratar isso como falha do Supabase nem como teste do certificado. Não houve conexão do aplicativo, exportação, restauração, armazenamento externo, criação de recursos ou alteração do banco.

Referências oficiais: [Conexões e SSL do Supabase](https://supabase.com/docs/guides/database/connecting-to-postgres), [Backups do Supabase](https://supabase.com/docs/guides/platform/backups) e o [inventário anterior FC-328](recovery-hosted-fc328-2026-11-20.md).

## Limites atuais

Os ensaios locais e de CI utilizam dados sintéticos e PostgreSQL descartável. Todos os portões externos permanecem `false`. A mudança desses valores exige recursos reais, responsáveis nomeados e evidência de homologação; portanto, o requisito 57 continua parcial e o projeto permanece NO-GO para produção.

## Reconciliação das quatro tarefas do gate — 30/12/2026

| Tarefa do gate | Evidência existente para reaproveitar | Lacuna que permanece |
| --- | --- | --- |
| `provision-private-backup-controls` | Contrato do adaptador externo exige HTTPS, checksum, não sobrescrita, KMS e retenção; PR #544 endureceu o limite mínimo de retenção no código. Evidências históricas de artefatos cifrados/Dropbox estão registradas em issue #339. | Storage/KMS/WORM, identidades, agendamento e alerta externos não foram provisionados/homologados. Presença por 32 dias não prova retenção imutável. |
| `provision-secret-vault-identities` | Inventário, allowlist e políticas versionadas; a limpeza da identidade temporária FC576 no Supabase-BR foi concluída no escopo autorizado (registro [7931191404](https://github.com/bonecodesign/FRALDAScycle/issues/339#issuecomment-7931191404)). | Isso não é cofre externo nem identidade de serviço homologada; vault, logs, menores privilégios reais e responsáveis seguem pendentes. Não repetir a limpeza FC576. |
| `reuse-scoped-isolated-restore-evidence` | FC570–573/FC574 comprovaram restauração isolada no escopo histórico de 621 linhas/207 entradas e conferências descritas nos registros. A checagem independente de presença/idade dos artefatos consta em [8132806420](https://github.com/bonecodesign/FRALDAScycle/issues/339#issuecomment-8132806420). | Reutilizar essa evidência; **não repetir a restauração**. Ela não prova backup nativo integral, RPO de 60 min, RTO de 240 min ponta a ponta ou recuperação sem ressuscitar remoções. |
| `test-rotation-and-emergency-revocation` | Política e contratos de rotação/revogação (90/180 dias, emergência até 60 min, sobreposição limitada) têm guardas de código e testes sintéticos. | Não há exercício real com cofre/identidades, revogação, auditoria independente ou responsável. Não rotacionar credenciais reais. |

A atualização evita uma restauração duplicada. Não altera flags de ativação nem as evidências exigidas `backup-control-report`, `vault-access-report`, `rpo-rto-restore-report` e `rotation-revocation-report`; nenhum gate fica aprovado por esta tabela.

## Responsabilidade humana aprovada em 20 de novembro de 2026

O responsável técnico interno será titular da operação de backup, cofre e recuperação; o substituto técnico assumirá apenas em indisponibilidade formal. Uma pessoa independente observará o ensaio completo trimestral e não poderá executar a restauração que avalia. O nível 5 revisará e aprovará o resultado final.

Essa governança não reduz a cadência técnica mensal definida neste documento: os ensaios mensais permanecem obrigatórios, e ao menos um ensaio completo por trimestre terá observação humana independente. O portão só poderá avançar depois da nomeação e aceite das pessoas, provisionamento autorizado da infraestrutura e comprovação real de RPO, RTO, retenção e restauração.


## Proteção de exclusões familiares após restauração — preparação técnica

A migração 178 captura UUID opaco e instante da exclusão na mesma transação. O candidato `database/child-deletion-restore.js` captura um snapshot sob locks, usa criptografia autenticada AES-256-GCM com chave exclusiva de 32 bytes e vincula o conteúdo à identificação da origem, ao SHA-256 do dump e à cobertura temporal. O replay exige checkpoint atual e confiável recebido independentemente do artefato, rejeita divergência de origem/dump/cobertura e aplica as exclusões de forma transacional e idempotente no banco de recuperação em quarentena. A resposta não autoriza liberação (`releaseAllowed: false`). Não há integração com a CLI real de recuperação, armazenamento remoto ou cofre.

O ensaio em CI substitui a tabela fictícia anterior pelo esquema real com dados inteiramente sintéticos: dump anterior à exclusão, artefato cifrado separado, perda da origem simulada pela remoção da base descartável, restauração isolada, rejeição de checkpoint ausente e alvo incorreto, replay repetido e preservação de perfis não afetados. Os testes de contrato verificam corrupção, checkpoint antigo, chave incorreta, cobertura insuficiente e minimização.

**Limite obrigatório:** o timestamp do snapshot não comprova que não houve exclusões posteriores; nenhuma evidência obtida apenas da cópia restaurada ou do próprio artefato comprova completude. O checkpoint precisa de guarda independente, autenticidade, proteção contra rollback e prova de cobertura até o ponto de interrupção da origem. Se essa prova faltar, a recuperação fica em quarentena e os dados familiares não podem voltar a operar. A janela entre captura e persistência externa não está eliminada. Não ativar o recurso nem exportar identificadores reais até aprovação da retenção, custódia externa de chave/checkpoint, procedimento de corte consistente e teste autorizado. Não reutilizar chaves existentes de backup por presunção.


## Decisão do fundador — 01/01/2027: fallback de perfis familiares

Aprovado: sem prova independente e completa das exclusões até a interrupção, **nenhum perfil infantil recuperado volta a ficar ativo automaticamente**. Após recuperação autorizada, o responsável pode cadastrar novo perfil com consentimento explícito atual; não reutilizar UUID, nascimento, emoji ou consentimento do perfil restaurado. Não é autorização de lançamento nem de expurgo do backup.

Implementação candidata: migração 179 (marcador de quarentena separado de exclusão voluntária, recibo restrito sem dados infantis) e `quarantineUnprovenChildRestore`. Somente em cópia de trabalho isolada, após verificar o SHA-256 do dump e aplicar migrações, antes de conectar aplicação/dispatchers. Exige nome explícito de banco descartável e confirmação, fecha os perfis restaurados e limpa seus dados operacionais nessa cópia, oculta avisos familiares históricos e cancela mensagens etárias antigas não entregues. Os tombstones locais significam proibição de reativar UUID antigo, não evidência de solicitação do titular; não exportá-los para a origem. A mesma operação não deve encerrar perfis novos: recibo vinculado ao digest impede repetição e digest divergente bloqueia. Recibo herdado/confuso exige nova análise isolada, nunca remoção automática. A cópia original permanece cifrada e intacta, sujeita à regra de retenção aprovada. A implementação não toca em dados hospedados nem liga a CLI de produção; retorna `releaseAllowed:false` e não substitui custódia independente, retenção, outras categorias/obrigações, ou autorização de go-live.

Referência de rastreabilidade: aprovação explícita do fundador no diálogo de 01/01/2027 após [registro do vault existente](https://github.com/bonecodesign/FRALDAScycle/issues/339#issuecomment-8286130363).


## Integração ao procedimento de recuperação (01/01/2027)

A entrada operacional existente `npm run db:restore` passa a executar `restoreGuardedWorkingCopy`. Ela aceita somente destino local descartável, vazio, com identidade explícita; recusa NODE_ENV=production, URL sem origem distinta, alvo remoto, alvo ocupado e ausência de confirmação do fallback. O digest efetivamente conferido por `executeRestorePlan` vincula o recibo de quarentena. A sequência é: verificar alvo, restaurar arquivo privado validado, verificar alvo, aplicar migrações, colocar os perfis familiares recuperados em quarentena sem prova de cobertura, conferir o recibo e retornar `releaseAllowed:false`. Nenhum prompt, aceite ou checkpoint informado pelo operador pode dispensar o fallback neste comando. Os testes brutos do laboratório continuam separados.

O banco precisa permanecer offline durante **todo** o processo; verificações de sessões nos pontos de controle não substituem isolamento de rede/credenciais nem impedem que alguém conecte um aplicativo fora do procedimento. Se qualquer etapa falhar, o alvo pode conter dados restaurados; manter isolado, não conectar a aplicação, e provisionar outra cópia descartável sob autorização, sem retry destrutivo sobre destino não vazio. O procedimento não altera a origem nem o backup, não ativa coleta, não exporta dados nem substitui homologação de retenção, custódia e demais gates. O ensaio usa o mesmo dump sintético existente em outro alvo descartável para comprovar especificamente a nova orquestração, não repete o backup remoto/Dropbox/Neon.
