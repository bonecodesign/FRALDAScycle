# FC-578 — primeiro pedido Sandbox e cancelamento (executor privado)

Titular autorizou uso exclusivo do telefone vinculado à própria conta nos pedidos simulados. Evidência no issue #339: BH Sandbox, 0 pedidos no período observado, créditos de R$1.000,00 providos pela Lalamove. Titular optou por manter temporariamente credenciais Sandbox; não reproduzir valores, reavaliar rotação antes de operação comercial.

**Não houve criação de pedido.** Este executor é a ligação necessária entre os componentes já testados e uma futura execução autenticada. Não modifica as rotinas sintéticas ou os workflows de cotação/autenticação existentes. Não cria infraestrutura, credencial, conta ou tabela.

## Execução autorizada
- Somente ambiente privado persistente, sob custódia autorizada, com Node 20+, checkout revisado e credenciais existentes injetadas de modo seguro. Nunca passar segredos/telefone em argumentos, chat, commits ou logs. Não usar runner efêmero.
- Preparar um único diretório privado, persistente, fora do checkout e com permissão 0700. Manter o mesmo diretório entre execuções e jamais excluir a intenção para repetir pedido. A falha de persistência interrompe o POST. Os arquivos de intenção, vínculo e terminalidade são exclusivos e restritos; não contêm telefone, segredo, payload bruto ou endereço.
- Variáveis necessárias: FC578_APPROVAL=FC578_ONE_SANDBOX_ORDER_CANCEL, FC578_PRIVATE_JOURNAL_DIR, LALAMOVE_SANDBOX_API_KEY, LALAMOVE_SANDBOX_API_SECRET, LALAMOVE_SANDBOX_AUTHORIZED_PHONE. O contato deve ser o próprio número autorizado, confirmado pelo operador, e não de terceiros. Usar apenas os créditos Sandbox; exigir confirmação de ausência de custo real. A execução bloqueia chaves de produção, GitHub Actions efêmero e piloto.
- Comando único, depois de CI integral aprovado: `node platform/tools/fc578-private-lalamove-sandbox-cancellation.mjs`. Limite conservador adotado para esta proposta: R$50 em créditos simulados para uma cotação LALAGO, não autorização de gasto real.
- Ordem: cotar rota pública BH; reservar intenção durável antes do POST; enviar exatamente um pedido; persistir vínculo; consultar o estado; cancelar somente se ASSIGNING_DRIVER; verificar CANCELED por GET; gravar terminalidade. Em resposta incerta, parar, reconciliar no portal com a intenção existente, nunca refazer POST. Não resetar slot após conclusão. Este ensaio não comprova entrega nem POD.

## Limites
As credenciais existentes do GitHub não são acessíveis ao conector e seus workflows atuais não permitem pedido. O executor precisa de sessão privada persistente autorizada com acesso aos segredos existentes, sem duplicação insegura. Fixtures não provam execução externa. Fonte: https://developers.lalamove.com/ (Sandbox, Phone Validation, Place Order, Cancel Order). NO-GO comercial, sem recarga, sem alteração Supabase.
