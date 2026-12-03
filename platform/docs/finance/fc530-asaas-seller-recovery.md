# FC-530 — recuperação segura do vendedor Sandbox

03/12/2026. FC529: run 47187517739 demonstrou escrita/leitura/limpeza sintética, jobs 144543536459 e 144544211223; remoção do writer e revogação do PAT registradas pelo Work no comentário 7390185186 do PR423. Não repetir a prova. Premium FC527 concluída. Não confundir prova sintética com recuperação da chave Asaas ou autorização de produção.

## Caminho preferencial de recuperação sem BaaS
Documentação atual do Asaas confirma que, no Sandbox, o acesso de uma subconta padrão é ativado por link encaminhado ao e-mail da conta-pai. Um administrador pode criar nova chave pelo painel da própria conta e desabilitar/excluir a anterior. O valor original não é recuperável. Não presumir acesso à caixa de e-mail, permissão administrativa ou disponibilidade das funções: confirmar no ambiente autorizado. Não abrir mensagens de terceiros, não enviar documentos reais, não expor link, senha ou chave ao chat. Sem login de teste antes de decidir se será necessário encerramento: login elimina uma condição da janela de encerramento gratuito de subcontas não-BaaS. Se houver dúvida sobre custo ou elegibilidade, parar.
 
Alternativa de rotação pela API da conta-pai exige habilitação temporária, whitelist ativa e IP autorizado; documentação enquadra gerenciamento continuado em BaaS ou filiais elegíveis. Não ativar BaaS, alterar whitelist, contratar IP fixo ou usar runner dinâmico como se fosse IP estável. Encerramento é irreversível, depende de autorização, condições específicas e janela inferior a 48h; não usar como rollback automático. Não criar nova subconta para contornar chave perdida.

## Sequência operacional candidata
1. Confirmar no painel Sandbox a modalidade padrão não-BaaS, acesso autorizado à caixa da conta-pai, ausência de custo real e identidade fictícia aceita; verificar como o titular poderá acessar e gerar/revogar chaves. A documentação confirma a rota, não seu funcionamento nesta conta.
2. Reconsultar inventário GET /accounts com minimização e paginação comprovada; antes de qualquer mutação exigir ausência de conta-alvo e de tentativa anterior incerta. Não repetir POST por timeout, erro de persistência ou resposta incompleta. Não presumir ausência apenas porque um filtro não retorna dados.
3. Preparar runner separado com revisão e aprovação humana, uma única criação Sandbox, acesso restrito ao segredo definitivo e credencial de escrita temporária nova somente após autorização específica (a anterior foi revogada). Exigir que a configuração de permissões da chave Asaas use somente o escopo necessário, confirmado na referência oficial. Nunca logar corpo de respostas, token, CPF, e-mail ou IDs.
4. Se ocorrer falha, parar criação e qualquer split. Reconciliar a identidade pela conta-pai; se o segredo estiver presente, verificar acesso somente GET sem sobrescrever. Se comprovadamente ausente e a subconta existir, acessar o painel autorizado pela rota de ativação, gerar uma chave substituta e custodiá-la diretamente, verificar identidade e acesso em job independente; revogar ou desabilitar a chave anterior após confirmação segura, sem afetar outras contas. Não criar segunda conta.
5. Só após verificação independente da chave, identidade e risco da chave antiga, liberar revisão do split. Revogar/remover writer temporário ao terminar. Sem pagamentos reais ou alteração de configuração produtiva.

## Entrega deste PR
Contrato puro, inativo, de decisão conservadora e 11 regressões sintéticas. Não recebe credenciais, não realiza rede, não habilita POST, não integra runtime e não comprova acesso ao e-mail nem recuperação externa. O retorno review_candidate é apenas candidato para revisão, nunca autorização de criação. Revisão humana de evidências externas indispensável. PR424 LGPD permanece separado; não promover matriz 48/70 ou piloto.

Fontes:
https://docs.asaas.com/docs/faq-sandbox (pergunta 21)
https://docs.asaas.com/docs/chaves-de-api
https://docs.asaas.com/docs/gerenciamento-de-chaves-de-api-de-subcontas
https://docs.asaas.com/docs/encerramento-de-subcontas-n%C3%A3o-baas
https://docs.asaas.com/reference/listar-subcontas
https://docs.asaas.com/reference/criar-subconta
