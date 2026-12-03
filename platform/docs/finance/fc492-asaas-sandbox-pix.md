# FC-492 — primeiro Pix fictício Asaas

Pré-requisito comprovado: FC-491, run 47004958918 attempt 2, job 143910490023, marker sandbox_authenticated. Autorização do titular exclusivamente Sandbox, incluindo pagamentos fictícios. Sem produção, dados reais, novo contrato, alteração hospedada ou ativação de runtime.

Um cenário fixo de R$ 20,00 fictícios; referência estável do cliente e da cobrança, busca exata por externalReference e rejeição de paginação/duplicidade, verificação do cliente com notificações desabilitadas, sem e-mail/telefone. CPF fictício da documentação oficial de transferências em Sandbox (não garantido para criação de cliente; se recusado, parar, não substituir por CPF real). POST apenas no domínio de Sandbox, sem redirects, prazo limitado, criação sem retry automático. GET de conferência antes da confirmação e depois, validação exata de cliente/referência/valor/billingType/id, conciliação pelo contrato existente com financialTransitionAllowed:false. CONFIRMED não equivale a saldo disponível; RECEIVED distinguido. Não executa estorno nem repasse.

## Execução autorizada
Após integração e CI integral, utilizar o ambiente já protegido asaas-sandbox com a chave existente, aprovação obrigatória e branch main. Workflow manual Asaas Sandbox — primeiro Pix fictício, escolher CONFIRMAR_PIX_FICTICIO uma única vez para criação. A reexecução da mesma run é somente leitura. Se houver timeout, HTTP ambíguo ou falha de conciliação, não disparar uma nova criação antes de consultar referências e revisar o estado. CONSULTAR_PIX_FICTICIO nunca faz POST. A listagem por referência reduz duplicidade mas não é garantia de idempotência do provedor nem proteção contra escritores externos concorrentes. Não alterar outros registros. Não excluir automaticamente a evidência. Saída minimizada sem credenciais, IDs do fornecedor, dados de pagador ou QR Code.

## Evidência esperada
Somente marcador ok:true, code:sandbox_pix_reconciled com amountCents:2000 e providerStatus CONFIRMED ou RECEIVED, financialTransitionAllowed:false, em execução autorizada, comprova o caso. Testes simulados não comprovam comunicação externa. Se a conta não estiver apta ao Pix, manter bloqueio e revisar situação, sem mudar cadastro ou habilitação comercial. Estorno, split, garantia, webhook real e cartão são etapas seguintes, não aprovadas por este caso. Nenhuma alteração da matriz oficial.

Fontes oficiais conferidas 02/12/2026:
- https://docs.asaas.com/reference/criar-novo-cliente
- https://docs.asaas.com/reference/listar-clientes
- https://docs.asaas.com/reference/listar-cobrancas
- https://docs.asaas.com/reference/criar-nova-cobranca
- https://docs.asaas.com/reference/confirmar-pagamento
- https://docs.asaas.com/docs/notificacoes
- https://docs.asaas.com/docs/testando-transfer%C3%AAncias
