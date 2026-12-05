# Lalamove — autenticação somente leitura (sandbox)

Em 05/12/2026 o fundador confirmou conta criada, acesso às duas credenciais de teste e autorizou preparar ambiente exclusivo. Nenhum segredo foi recebido ou armazenado nesta alteração.

## Procedimento
1. Revisar e integrar o PR somente com CI integral verde na SHA exata.
2. Criar ambiente GitHub Actions `lalamove-sandbox` com restrição de implantação à branch main, aprovação do responsável quando disponível e sem segredos de produção.
3. Pelo canal seguro do GitHub, cadastrar somente `LALAMOVE_SANDBOX_API_KEY` e `LALAMOVE_SANDBOX_API_SECRET`, com prefixos pk_test e sk_test respectivamente. Não enviar em chat, arquivo ou log.
4. Executar manualmente o workflow Lalamove Sandbox com confirmação `CONFIRMAR_LALAMOVE_SANDBOX`. O job aceita somente o repositório e a branch main, o ator bonecodesign e o evento manual.
5. Conferir resultado: autenticação HTTP 200 e catálogo de cidades BR, indicação de BH e contagem de serviços. O código não imprime payload, contatos, credenciais ou erros brutos. Não usar esse resultado como comprovação de cobertura real, preço ou homologação total.

Fonte: https://developers.lalamove.com/ (Authentication / Get City Info).

## Limites
GET somente em https://rest.sandbox.lalamove.com/v3/cities. Sem redirecionamento, cotação, pedido, cobrança, recarga, alterações Asaas ou Supabase e sem ativação. Rejeita chaves de produção antes de acessar rede. Testes sintéticos antes do passo autenticado. Não promover a matriz ou os 11 gates formais por este teste isolado. Ambiente e segredos ainda não confirmados. Próximos blocos: cotação, ciclo de pedido sandbox, callbacks, prova, cancelamento, falhas e conciliação.
