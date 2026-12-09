# FC579 — acionamento manual da FC578 pelo GitHub Actions

Alternativa solicitada pelo titular: usar o botão Run workflow, sem Termux, Work, TinyFish ou serviço novo. O executor FC578 já foi aprovado no PR487, commit 619285431f443cd0bf6936cbdbcebcf8d24c02f2. A alternativa usa esse commit fixo e não modifica os workflows de autenticação/cotação, o executor CLI ou seus testes.

## Condições
- Repositório público; ambiente GitHub existente lalamove-sandbox. Preservar os Secrets LALAMOVE_SANDBOX_API_KEY e LALAMOVE_SANDBOX_API_SECRET. Cadastrar LALAMOVE_SANDBOX_AUTHORIZED_PHONE como **Secret do ambiente**, somente se ainda não existir, no formato +55 DDD celular do titular autorizado. Não usar variável pública nem input do workflow para telefone. Não mostrar o valor no chat.
- Conta, mercado BR e créditos Sandbox confirmados pelo titular; confirmação de custo real zero. Proibido produção, recarga, contratação, alteração Supabase.
- Somente ator e acionador bonecodesign, branch main, workflow_dispatch, tentativa original. Checkout fixado no commit revisado. Testes sem credenciais antes da execução. Limite de cotação R$50 em créditos simulados. Um pedido e cancelamento somente se ASSIGNING_DRIVER; até cinco chamadas à API da Lalamove.
- Permissão temporária contents: write exclusivamente necessária para criar marcadores GitHub atômicos; nenhuma gravação de código pelo executor. O token GitHub é enviado apenas ao host api.github.com, nunca à Lalamove. Nenhum dado pessoal ou identificador de fornecedor gravado em tags ou logs.

## Acionar após integração
Actions > Lalamove Sandbox - FC578 pedido unico e cancelamento > Run workflow > main.
Confirmação: CONFIRMAR_FC578_SANDBOX_UNICO_SEM_CUSTO_REAL.
Executar uma única vez. Não usar Re-run jobs. Confirmar o saldo simulado e o ambiente Sandbox antes de acionar.

## Reserva persistente e limites da alternativa
Runner hospedado é efêmero: não tratar seu sistema de arquivos como journal durável. A tag fixa fc578-sandbox-order-claimed-v1 é criada atomicamente antes de qualquer POST de pedido; se já existe ou não for confirmada, nenhum novo POST é permitido. As tags fc578-sandbox-order-bound-v1 e fc578-sandbox-order-canceled-v1 registram etapas concluídas, referenciando somente o SHA do workflow. Não apagar, mover ou recriar tags; não constituem release comercial. Uma falha de gravação interrompe a execução. A execução CLI privada original continua disponível como alternativa, mas não deve ser acionada paralelamente.

Este adaptador não equivale ao journal privado com identificadores completos. O vínculo exato é validado em memória durante uma execução e a identidade do pedido permanece no portal Sandbox. Em falha incerta, interromper e reconciliar pelo portal (cidade BH, intervalo da execução, rota Praça da Liberdade/Praça Sete); não repetir POST, nem pelo CLI. Não afirmar correlação se não for possível identificá-la com segurança. Os marcadores não comprovam entrega, POD ou webhook externo. Não divulgar IDs, contatos, payloads ou segredos em evidências.

Resultado esperado: sandbox_order_canceled, initial ASSIGNING_DRIVER, final CANCELED. O operador deve verificar Records e Wallet no Sandbox, e o GitHub deve registrar apenas evidência sanitizada. Nenhum pedido externo foi criado durante a preparação.
