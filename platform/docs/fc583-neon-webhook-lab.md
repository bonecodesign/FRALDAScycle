# FC583 — laboratório HTTPS Neon para Lalamove Sandbox

Laboratório exclusivamente FC582, projeto sparkling-recipe-71051335, branch main br-young-union-bejx6393, região Ohio, plano Free. Supabase original e Vault não utilizados. Nenhum dado de produção migrado.

## Estrutura implantada

- Função lalamovewebhook, deployment 1 Node.js 24, fonte do commit a76811411dfa3d4bc8d437b95f5549fc36504f3b e verificador existente. ZIP com index.mjs (adaptador) e lalamove-sandbox-webhook-verifier.mjs (verificador).
- FC_WEBHOOK_MODE=inactive, FC_WEBHOOK_LAB_DATABASE_URL protegido, sem chaves Lalamove implantadas. O modo fechado não lê payload nem confirma handshake. GET /health informa somente o modo, não comprova autenticação.
- Tabela fc_webhook_private.receipt: três digests hexadecimais e timestamp de recepção; sem corpo, identificador bruto, telefone, URL de POD ou credencial armazenados. Deduplicação de envelope assinado, não de transição comercial.
- Role fc_webhook_receiver dedicada: SELECT/INSERT na tabela; UPDATE, DELETE, CREATE no esquema e associação neon_superuser verificadas falsas. SQL parametrizado fixo e host/role/database exatos do laboratório. Timeout local HTTP, timeout de role e lock configurados; não assumir que HTTP honra todas as configurações de sessão sem teste real.
- Deploy protegido: Secret de banco restrito transferido diretamente pelo conector Neon, sem imprimir valor. URI retornada pelo provedor usa host pooler; normalizada somente para host direto do mesmo compute conhecido. Config variables indisponíveis; modo inativo também armazenado como Secret. Nenhuma configuração anterior de função substituída.

## Limites e próxima ativação

A implantação Neon foi confirmada completed/active, mas o GET remoto de saúde não pôde ser confirmado pelo cliente web. Os testes da adaptação ainda precisam de CI. Antes de ativar: verificar o HTTP real, confirmar persistência restrita com fixture e limpeza/isolamento das evidências sintéticas; transferir com segurança as duas chaves Sandbox já existentes (nunca copiar de capturas, nem publicar Secrets ou enviar em logs). Manter assinatura, caminho, limite do corpo, janela de tempo e persistência antes de ACK. Validar handshake separadamente de evento. Identificar ordem autorizada pelo digest derivado e confrontar com consulta GET; metadados externos não assinados são apenas hints. Nenhum evento autoriza entrega, mutação de pedido ou liberação financeira. Sem novo pedido até autorização específica; não reutilizar workflows one-shot FC578/FC580. Não cadastrar URL no portal antes da prova de saúde e configuração. A URL estável pode permanecer sob custódia em modo inativo após o teste; não significa remoção da configuração do fornecedor.

Fontes: https://github.com/neondatabase/website/blob/main/content/docs/compute/functions/deploy.md e https://neon.com/blog/neon-free-plan-1-gb-per-project .
