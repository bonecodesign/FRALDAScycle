# FC597 — auditoria e encerramento da homologação Neon/Lalamove Sandbox

## Evidências confirmadas
- FC594, PR502, run 48858106744: 401 para assinatura inválida, 200 para evento sintético válido e replay; um único recibo, três digests coincidentes; 503 após expiração.
- FC595, PR503, run 48860547913: PATCH único Sandbox HTTP200, URL exata confirmada; quatro pares ativos, fechamento confirmado.
- FC596, PR504, run 48882573576: um único pedido Sandbox autorizado, dois recibos autenticados com digest de pedido correspondente e digests assinados distintos. Janela inicial terminou sem concluir entrega; não repetir criação.
- FC596, PR505, run 48903922932: consulta autenticada GET, vínculo HMAC e identidade confirmados; COMPLETED, POD SIGNED, timestamp válido. Imagem HTTPS não validada; podMetadataVerified=false. Portal apresentou erro e estado divergente, mas causa raiz não comprovada. Evento específico de conclusão/POD não demonstrado pelos recibos existentes.
- Nenhuma autorização de liberação financeira. Não promover para produção com base neste ensaio.

## Contenção executada
- Laboratório isolado fc_webhook_lab, controle explicitamente fechado (-infinity).
- Três recibos preservados (um sintético e dois correlacionados ao pedido genuíno).
- Receiver: INSERT em receipt permitido, UPDATE/DELETE negados; SELECT no controle permitido, INSERT/UPDATE/DELETE negados.
- Deployment 18, current/active completed, modo inactive solicitado; ambiente somente FC_WEBHOOK_LAB_DATABASE_URL e FC_WEBHOOK_MODE. Cópias das duas chaves Lalamove removidas da configuração corrente. Não afirmar eliminação de versões históricas.
- Prova externa de encerramento: workflow FC597 sem credenciais, quatro pares GET /health HTTP200 inactive e POST vazio /fc-lalamove-v3 HTTP503 sandbox_inactive, build FC591; registrar resultado após execução.
- Desvinculação da URL Sandbox ainda depende de verificação no Partner Portal. API oficial documenta PATCH com URL válida, não DELETE/remoção. Não inventar endpoint nem configurar URL alternativa. Se não houver remoção/desativação explícita no portal, solicitar suporte partner.support@lalamove.com. Enquanto isso receptor fechado.
- Token de administração Neon temporário FC585_NEON_LAB_API_KEY: revogação no painel da origem após confirmar identidade; list_credentials do branch mostrou apenas credenciais padrão AI gateway e object storage, que devem permanecer intocadas. Retirar Secret temporário do GitHub depois da revogação; preservar chaves Lalamove originais, contato autorizado, recibos e demais credenciais de infraestrutura. Remover FC596_SANDBOX_ORDER_ID somente após decidir se haverá reconciliação complementar; sem expor valores.

## Parecer
Homologação Sandbox com ressalvas: cadastro, autenticação, recebimento, persistência, deduplicação, correlação e entrega por GET comprovados. Evidência integral do POD (imagem) e evento terminal específico ainda pendentes; exigir antes de declarar cobertura integral ou liberar operação comercial. Encerramento técnico do laboratório não equivale a homologação integral. Não repetir pedidos, contratar serviços, recarregar saldo, alterar Supabase original, publicar ou revogar credenciais não identificadas.

Referência oficial: https://developers.lalamove.com/ (Webhook, Order Details, Proof of Delivery).
