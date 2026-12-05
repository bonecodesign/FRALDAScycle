# FC-534 — receptor temporário de webhook Asaas Sandbox

## Estado atual

- receptor `asaas-sandbox-webhook` ativo exclusivamente no Supabase existente;
- aceita somente `POST` com token temporário rotacionado, validado por SHA-256;
- limitado ao evento `PAYMENT_REFUNDED`;
- grava apenas metadados mínimos e hash SHA-256 na caixa de entrada existente;
- não cria cobranças, não movimenta saldo e não executa transições financeiras locais;
- **webhook ainda não foi cadastrado no painel Asaas Sandbox**: a entrega externa e a prova ponta a ponta continuam pendentes.

O cadastro no painel exige nome, URL HTTPS, API v3, envio não sequencial, token temporário, e-mail de alerta e somente o evento `PAYMENT_REFUNDED`. O formulário reiniciou antes da persistência; nenhum token de tentativa foi salvo no Asaas.

Não promover a homologação de webhook como concluída até existir prova autenticada de recepção e registro na caixa de entrada.
