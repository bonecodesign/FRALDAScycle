# Persistência de intenção logística — decisão de segurança

O journal do PR #457 é uma fundação offline de uso único. Não está conectado à rede. O repositório bonecodesign/FRALDAScycle é público; não guardar identificadores de pedidos, cotações, Request-ID, contatos, payloads ou segredos em commits, branches, issues ou logs públicos. Os identificadores dos ensaios sintéticos locais são fictícios.

## Estratégia recomendada (ainda não habilitada)
Usar armazenamento PostgreSQL de homologação já existente, privado e comprovadamente segregado, após verificar backup/restauração, permissões, conectividade e ausência de operações reais. Não criar projeto, contratar serviço ou alterar banco hospedado nesta etapa.

- Uma tabela isolada com slot de ensaio único, chave primária e inserção atômica antes do POST. A perda de resposta da reserva bloqueia criação até reconciliação.
- Estados append-only ou transições condicionadas à versão e identidade: intenção reservada, pedido vinculado, terminal verificado. Nunca apagar automaticamente a intenção.
- Reserva, Request-ID e quotationId persistidos antes da chamada; vínculo do orderId após resposta; sem repetição do POST em timeout.
- Credenciais apenas em ambiente protegido, função dedicada com mínimo privilégio; acesso público e anônimo negado; logs apenas de estados e resultados sanitizados.
- Testar disputa entre duas conexões, reinício de runner, timeout, corrupção, falha de escrita, rollback e recuperação sem nova criação.
- Aprovação humana separada antes de conectar ao Sandbox e apenas com contato de teste autorizado pelo fornecedor.

## Alternativas descartadas
Arquivo local de runner, cache e artefato com expiração não são fonte de verdade entre execuções. Branch/issue pública não atende confidencialidade. Secret de ambiente não oferece inserção atômica de intenção nem trilha de estado adequada.

Nenhum armazenamento externo foi criado ou alterado. Nenhum pedido foi criado. Gate externo segue bloqueado.
