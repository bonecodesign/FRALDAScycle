# FC-534 — receptor temporário de webhook Asaas Sandbox

A função `asaas-sandbox-webhook` é exclusiva da homologação. Ela aceita apenas `POST` autenticado pelo cabeçalho `asaas-access-token`, limita o corpo a 64 KiB e processa somente `PAYMENT_REFUNDED`.

Ela registra na caixa de entrada existente somente o identificador do evento, tipo, identificador da cobrança, candidato e SHA-256 do corpo. Não persiste o corpo, não cria cobranças, não altera saldo e não executa transição financeira local.

O hash do token é a única configuração versionada. O token em si é temporário, nunca é salvo no GitHub e será removido da configuração do Asaas e da função ao encerrar a homologação.
