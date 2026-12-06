# Lalamove — passagem de testes internos para homologação externa

## Evidência e limites (05/12/2026 BRT)

- PR #453: autenticação BR e presença de BH no Sandbox, run 47584537690.
- PR #454: cotações LALAGO e CAR em BRL, run 47585683124. Valores são simulados.
- PRs #456–458 e #460: ciclo de pedido fictício, registro local e PostgreSQL isolado; nenhum pedido externo.
- PRs #462–466: metadados POD, assinatura, inbox e receptor HTTP local. Nenhuma publicação ou evento genuíno comprovado.
- PR #467: venda e duas pernas de troca, apenas correlação de fixtures. Venda tem cotação e plano sem shipment_id; entrega posterior é vinculada pela transação. Troca usa shipment_id distinto por perna. Cotação paga precisa estar locked. Nenhum repasse.
- FC-464: recuperação sintética PostgreSQL aprovada em 02/12/2026, não restauração integral do Supabase hospedado.

## Ordem obrigatória de avanço

1. Comprovar recuperação aplicável do ambiente hospedado e acesso restrito, com inventário e evidência de restauração isolada. Não restaurar sobre o banco existente. Não repetir recuperação sintética já comprovada como se fosse recuperação real.
2. Preparar armazenamento de intenção única e inbox em área privada, com papel mínimo, sem exposição Data API. Confirmar timeout, backup e recuperação. Nenhuma credencial ou identificador bruto em repositório público.
3. Confirmar com fornecedor contato de teste BR autorizado ou usar contato próprio com autorização específica do titular. Referência oficial https://developers.lalamove.com/ (Phone Validation) exige E.164 e validação adicional; não inventar números nem usar telefone de terceiros.
4. Configurar receptor Sandbox separado, com caminho exato assinado, limite de corpo, segredo exclusivo, sem alteração no receptor Asaas. Primeiro handshake não comprova evento; só registrar prova de evento autêntico após consulta ao armazenamento privado.
5. Com autorização específica, executar uma criação Sandbox, reservar intenção durável antes do POST, vincular resposta, consultar status e cancelar se permitido. Sem repetição se resposta incerta; reconciliação manual. Registrar somente evidência sanitizada. Rodada independente para simular entrega e POD.
6. Confrontar prova logística autenticada com pagamento protegido Asaas, confirmação do comprador e validação independente. Vendas e trocas: sem compensar pagamentos entre pernas. Doações: retirada institucional, sem frete. Não liberar fundos.
7. Manter gates comerciais falsos até evidências e aprovações formais. Não confundir progresso de código, prova Sandbox e prontidão comercial.

## Não autorizado neste pacote

DDL hospedado, publicação do receptor, geração de pedido ou cobrança, uso de telefone pessoal, ativação comercial, serviços novos ou gastos. A prova externa não está concluída. Este roteiro é um registro de bloqueios, não evidência de sua resolução.
