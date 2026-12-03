# FC-528 — custódia segura da subconta de vendedor (proposta de homologação)

03/12/2026. FC527 concluiu primeira cobrança Premium fictícia de R$14,90 e encerramento (run 47157167533, job 144434293481). Não repetir criação. FC521: conta-pai PJ aprovada, inventário vazio. FC517/522 condicionam criação de uma única subconta Sandbox à custódia comprovada da apiKey devolvida uma vez.

## Caminhos sem novo serviço contratado

A. Reutilizar sessão GitHub CLI autenticada em dispositivo confiável do titular, com criação da subconta e gravação imediata da chave via stdin em Secret do ambiente protegido asaas-sandbox. Não registrar em arquivo, argumentos, logs ou chat. Requer dispositivo autenticado e execução interativa; não presumir sua disponibilidade.

B. Automatizar em runner protegido mediante autorização separada para credencial GitHub de curta duração, limitada ao repositório FRALDAScycle e permissão Environments: write (não acesso administrativo geral). O token padrão GITHUB_TOKEN não oferece esse escopo configurável. A permissão alcança outros Secrets de ambiente do mesmo repositório: não é restrição a um único nome; risco precisa ser aceito. Não criar PAT, enviar token ao chat nem ampliar permissões automaticamente. Revogar token de escrita após homologação. Se a alternativa A for viável, evita esse token adicional.

Documentação oficial: https://docs.github.com/en/rest/actions/secrets#create-or-update-an-environment-secret ; https://docs.github.com/en/actions/concepts/security/github_token ; https://docs.github.com/en/actions/reference/security/secure-use

## Prova obrigatória antes de POST /accounts

1. Confirmar autorização do caminho de custódia, projeto/ambiente exatos, acesso ao ambiente protegido, revisão humana e branch main; manter as proteções existentes.
2. Inventariar apenas os nomes dos Secrets alvo, sem sobrescrever existentes. Nome de prova: FC_SELLER_CUSTODY_PROBE. Nome candidato definitivo: ASAAS_SANDBOX_SELLER_API_KEY. Nome candidato de token temporário (somente opção B): FC_SELLER_CUSTODY_WRITER. Nenhum nome implica existência.
3. Gravar um desafio aleatório exclusivamente sintético via stdin do gh secret set --env asaas-sandbox --repo bonecodesign/FRALDAScycle ou API oficial com cifra sealed box e chave pública obtida do ambiente correto. Não publicar desafio, hash de credencial real ou ciphertext em repositório público. Comparar compromisso SHA-256 do desafio sintético em nova execução protegida; remover somente o Secret de prova criado pelo teste após verificação. Recusar se o nome já existir. Não executar esta prova contra o provedor financeiro.
4. Validar comportamento em caso de resposta incerta, falha de gravação, Secret existente, timeout e divergência da leitura. Não repetir criação após resultado inconclusivo.
5. Antes da criação real de teste, verificar identidade sintética oficial aceitada pelo Asaas, inventário atual vazio, conta-pai PJ, Sandbox e ausência de custos reais; confirmar habilitação relevante e não ativar escrow/BaaS. Construir mecanismo de recuperação caso POST crie subconta, mas a custódia falhe; se não houver recuperação autorizada e comprovada, manter POST bloqueado. Não descartar chave retornada nem mascarar falha como sucesso.
6. Somente após aprovação dos gates, executar uma criação fictícia com referência única, guardar credencial diretamente e provar acesso GET da subconta em execução protegida independente, sem expor valor. Nenhuma chave de produção. Uma falha de rede exige conciliação antes de qualquer retry. Sem alterações em Supabase, Dropbox ou ambiente de produção.

## Estado
Este documento não concede a permissão, não cadastra token ou Secret, não cria workflow de rede, não cria subconta e não homologa custódia. A aprovação do titular da abordagem A/B e a prova operacional são indispensáveis. A criação de subconta e os testes de split/escrow ficam bloqueados até evidência. Sem TinyFish, sem custos novos e sem promoção da matriz.
