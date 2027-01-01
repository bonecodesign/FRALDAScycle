# Banco de dados de produção

O destino oficial é PostgreSQL. As migrações são incrementais, imutáveis depois de aplicadas e executadas por ordem numérica.

## Primeiro domínio persistente

A migração `001_initial.sql` cria:

- usuários, papéis e verificação;
- sessões revogáveis com armazenamento apenas do hash do token;
- endereços;
- anúncios de venda, troca e doação;
- transações e ciclo de disponibilidade;
- trilha de auditoria.

## Segurança

Credenciais não entram no repositório. Use `DATABASE_URL` e um gerenciador de segredos por ambiente. Produção deve exigir TLS, backups automáticos, point-in-time recovery e uma função de aplicação sem privilégios de criação de esquema.

## Backup e teste de restauração

Os comandos exigem as ferramentas oficiais do PostgreSQL instaladas no ambiente operacional.

```powershell
$env:DATABASE_DUMP_PATH="C:\backups\fraldacycle.dump"
npm run db:backup
```

A restauração pela CLI aceita apenas cópia de trabalho nova, vazia e desconectada da aplicação, em PostgreSQL local descartável. A URL da origem (identidade apenas; não há conexão com ela) fica separada da de destino, que deve usar `127.0.0.1` e nome iniciado por `fc_child_restore_`. Sem prova de cobertura integral das exclusões, a CLI **sempre fecha todos os perfis infantis restaurados**, exige novo consentimento e retorna `releaseAllowed:false`. Nunca é comando de lançamento.

Exemplo ilustrativo, com dados fictícios, em máquina isolada. A base de destino deve ter sido criada vazia antes de executar; forneça a URL da origem pela configuração protegida existente:

```powershell
$env:RESTORE_DATABASE_URL="postgresql://usuario_local@127.0.0.1:5432/fc_child_restore_lab"
$env:DATABASE_DUMP_PATH="C:\backups\fraldacycle.dump"
$env:CONFIRM_DATABASE_RESTORE="RESTORE"
$env:CONFIRM_UNPROVEN_CHILD_RESTORE="QUARANTINE_UNPROVEN_RESTORE"
$env:CONFIRM_GUARDED_RESTORE_TARGET="127.0.0.1:5432/fc_child_restore_lab"
npm run db:restore
```

A CLI verifica arquivo e checksum, recusa destino não vazio ou com outras sessões, restaura, aplica migrações no destino e grava recibo de quarentena. Qualquer falha mantém a cópia fora de operação; **não conectar aplicação ou workers**. O comando não restaura sobre banco remoto, não altera a origem nem autoriza liberação. Os utilitários programáticos brutos são reservados a ensaios isolados e não substituem esta regra.

Credenciais são passadas ao cliente PostgreSQL por variáveis de ambiente e nunca aparecem nos argumentos do processo. O arquivo de backup não deve entrar no Git nem ser armazenado sem criptografia.

As URLs do utilitário aceitam somente `sslmode` como parâmetro de query (e apenas valores reconhecidos pelo PostgreSQL); opções desconhecidas ou repetidas são rejeitadas para não serem silenciosamente ignoradas. IPv6 e nomes de banco percent-encoded são normalizados. O subprocesso recebe variáveis `PG*` derivadas e caminhos explícitos de certificados TLS, não as URLs completas de origem/destino nem variáveis herdadas que alterem o alvo da conexão.
