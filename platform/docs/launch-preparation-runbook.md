# Preparação operacional até o lançamento real

**Piloto e produção permanecem bloqueados.** A preparação técnica tem resultados parciais. Decisões internas cabem ao fundador; provas de fornecedor, execução física e controles independentes continuam pendentes.

A [matriz oficial](requirements-matrix.json) reúne 48 requisitos concluídos, 11 parciais e 11 bloqueados. A [fila de conclusão](https://github.com/bonecodesign/FRALDAScycle/issues/339#issuecomment-8103875298) agrupa os 22 itens em cinco frentes de trabalho e preserva as nove áreas do plano de novembro.

| Frente | Itens da matriz | Áreas deste roteiro | Próxima prova que faz diferença |
|---|---|---|---|
| Pagamento, logística e fornecedores | 2, 3, 10, 12, 60, 61 | 1 e 7 | Demonstrar as reversões individuais e o resultado da disputa. Fechar tarifas, frete, prova de entrega, saída e decisão de seguro. |
| Jurídico e privacidade | 26, 27, 28, 31, 32, 33, 45, 46 | 2 e 4 | O fundador avalia e registra finalidade, hipóteses legais consideradas, melhor interesse, retenção e versões; manter features desligadas até as salvaguardas aplicáveis. |
| Infraestrutura e mídia | 41, 57, 59 | 3 e 6 | Comprovar a cadeia de imagens e medir a recuperação completa, com alertas e acesso segregado. |
| Operação e doações | 49, 51, 56, 62 | 5 e 8 | Confirmar canais, escala, aceites das pessoas e capacidade das instituições. |
| Piloto BH | 67 | 9 | Registrar os três resultados humanos que faltam. |

Validar a estrutura do [plano original](../config/launch-preparation.v1.json) a partir de platform/ com o comando abaixo.

```bash
npm run launch:preparation:validate
```

As 37 tarefas e 37 evidências são o escopo original. Para saber o que continua aberto, conferir as provas abaixo antes de executar uma tarefa. O validador preserva o bloqueio de lançamento e não aciona fornecedores.

## Regra de execução

1. O fundador abre a frente e mantém o gate fechado.
2. Próximo ao lançamento, cada pessoa recebe conta individual e aceita formalmente sua função.
3. Evidência sensível fica em repositório privado; o GitHub público recebe somente referência opaca, resultado, data e aprovadores.
4. A pessoa que executa não pode aprovar a própria evidência quando o gate exige independência.
5. Achado crítico ou alto bloqueia lançamento. Achado médio precisa de mitigação antes do lançamento e correção em até 30 dias. Achado baixo vence em 90 dias ou antes da próxima expansão.
6. Somente depois de todos os gates técnicos, contratuais, externos e de independência que realmente se aplicam, o fundador registra a decisão final. A assistência do Codex não preenche uma segunda função humana.

## Ordem e condição de saída

### 1. Pagamentos, frete e troca

O [registro financeiro mais recente](https://github.com/bonecodesign/FRALDAScycle/issues/339#issuecomment-8015660303) prioriza o PagBank. O Asaas está em espera e a Zoop em reserva. A referência ao Asaas no plano de novembro é histórica.

- Preservar as [provas de Connect, divisão, custódia, liberação, devolução ao comprador e ocorrência da contestação](https://github.com/bonecodesign/FRALDAScycle/issues/339#issuecomment-7894773615). A avaliação experimental segue em 7/10.
- Usar somente evidência nova do mesmo pedido. Conferir o valor devolvido ao comprador, a conta e a parcela de cada recebedor. No exemplo sintético de R$ 10, a plataforma deve ter reversão de R$ 1 e o vendedor de R$ 9. Esses valores pertencem ao ensaio e não definem a tarifa comercial. Rejeitar totais sem identificação e valores individuais, inclusive se uma rotina antiga exibir sucesso pela soma.
- Exigir o resultado financeiro definitivo da contestação e um registro independente para comparar a liquidação com o livro interno. Manter o chamado em espera. Não repetir pedido, liberação, estorno ou consulta periódica.
- Aproveitar a [evidência logística](fc597-neon-lalamove-closure.md). Faltam a imagem de entrega e o evento terminal específico. Metadados isolados não confirmam recebimento.
- Conferir condições de venda, tarifa absorvida pelo vendedor, repasses, comissão logística e diferença na troca. Registrar a cobertura das duas entregas da troca. O processamento do frete (item 12) permanece suspenso até decisão específica.

**Condição de conclusão.** Exigir a tabela aprovada, os comprovantes vinculados às operações, a conciliação externa por recebedor e a revisão final.

### 2. Dados infantis e perfis familiares

- o fundador revisa o [pacote de privacidade](approval-packets/01-privacidade-dados-infantis.md), o [dossiê dos perfis](legal/FC-LEGAL-AUDIT-004-dossie-dados-infantis-requisitos-26-33-v1.md) e o [inventário de exclusão](privacy-deletion-beta.md);
- registrar por dado a finalidade, hipótese legal considerada, acesso, retenção, eliminação, melhor interesse e risco residual;
- preservar os campos da [pessoa jurídica própria](legal/FC-LEGAL-DEC-001-cnpj-proprio-pendente.md) até confirmar os dados reais da controladora;
- registrar decisão e versão do fundador; o assistente pode localizar fontes e apontar lacunas, sem assinar nem aprovar;
- manter coleta infantil desligada até decisões registradas e controles técnicos/operacionais aplicáveis comprovados. Acessos emergenciais que exigem dupla aprovação continuam indisponíveis sem segunda pessoa.

**Saída:** registro datado do fundador e documentos versionados. Isso não é parecer profissional nem autorização automática de ativação.

### 3. Marketplace e mídia

- obter ambiente autorizado de armazenamento/processamento;
- executar lote de 500 imagens artificiais;
- medir telefone/e-mail, QR, falso positivo, EXIF e antimalware;
- revisar falsos resultados com pessoas distintas de níveis 2 e 3.

**Saída:** métricas mínimas atendidas, privacidade aprovada e relatório independente.

### 4. Exclusão, retenção e Termos

- conferir as contagens de retenções de conteúdo e o histórico dos pedidos de preservação. A existência de um pedido histórico, inclusive recusado, não demonstra um bloqueio ativo. Verificar as obrigações vigentes em separado;
- o fundador decide a retenção por categoria e registra fundamento, exceções e riscos;
- o fundador aprova a versão final dos Termos e da Privacidade; nenhuma aceitação real é habilitada por esta decisão documental;
- qualquer purga exige autorização específica, escopo delimitado e observação; não executar purga de produção agora;
- comprovar banco, objetos, cache e expiração de backup antes de alegar exclusão integral;
- preparar aviso e aceite, sem envio externo até aprovação e autorização explícitas.

**Saída:** decisão do fundador, documentos versionados e, somente quando futuramente autorizados, relatório de purga e evidência de comunicação/aceite.

### 5. Notificações, suporte e incidentes

- usar o [pacote de operação e doações](approval-packets/03-operacao-suporte-instituicoes.md) para reunir os aceites em uma rodada privada;
- confirmar o [e-mail oficial, o atendimento no aplicativo e o WhatsApp restrito a incidentes críticos](decisions/FC-DEC-2026-11-18-canais-suporte-email-chat-app.md);
- formar dois turnos, com nível 2 por turno e escalonamento 3/4/5;
- nomear responsável técnico, substituto e observador independente;
- ensaiar falha de pagamento, exposição simulada de dados e falha logística. Registrar os achados, inclusive quando a revisão concluir que nenhum foi encontrado. Aproveitar a mesma observação de recuperação para a área 9.

**Saída:** entrega de canal comprovada, escala aceita, papéis aceitos e exercício aprovado.

### 6. Backup, recuperação e credenciais

- provisionar bucket privado, KMS, versionamento e retenção imutável;
- provisionar cofre e identidades por serviço;
- aproveitar a comparação das 621 linhas restauradas em 207 entradas registrada no item 57. Medir os tempos do serviço completo em ensaio isolado e conferir objetos, permissões, agendamento e alertas;
- testar rotação e revogação emergencial.

**Saída:** RPO até 60 minutos, RTO até 240 minutos, logs mínimos, ensaio mensal e observação independente trimestral.

**Medição local sem banco.** Informar, em UTC e nesta ordem, o instante do último dado recuperado e verificado, o início da indisponibilidade e o instante em que o serviço voltou e foi validado. O exemplo é fictício.

~~~sh
node tools/recovery-objectives.mjs --drill 2026-12-21T23:00:00Z 2026-12-22T00:00:00Z 2026-12-22T04:00:00Z
~~~

O comando mede em milissegundos a janela de perda de dados e a duração da indisponibilidade. Um resultado dentro das metas não certifica a infraestrutura nem substitui os comprovantes da recuperação.

### 7. Fornecedores, saída e seguro

- revisar exportação, eliminação, suboperadores, rescisão e continuidade;
- ensaiar saída sem depender de dado ou credencial real;
- manter seguro como não contratado, salvo nova proposta e decisão.

**Saída:** condições de saída aprovadas, portabilidade comprovada e decisão formal sobre seguro.

### 8. Instituições e doações

- selecionar uma ou duas instituições de Belo Horizonte;
- nível 2 verifica documentos, representante e capacidade;
- nível 3 aprova e nível 4 é notificado;
- realizar retirada sintética e confirmação bilateral.

**Saída:** referências auditáveis, aceite do representante, capacidade comprovada e ensaio aprovado.

### 9. Piloto BH e acessibilidade

A [reexecução técnica de dezembro](pilot-technical-recheck-2026-12-22.md) comprovou publicação, busca, início de negociação e navegação por teclado. O [PR #535](https://github.com/bonecodesign/FRALDAScycle/pull/535) ampliou a cobertura sem aumentar o total de 18/21. Usar o [roteiro humano atualizado](pilot-human-preparation-fc311.md) para as três pendências.

- testar Android/TalkBack, iPhone/VoiceOver e Windows/NVDA físicos;
- executar sessão com especialista independente e pessoa usuária de tecnologia assistiva;
- concluir nomeação e exercício de rollback.

**Saída:** três evidências humanas concluídas, achados tratados e ata formal de `GO/NO-GO`. Mesmo 21/21 técnico não substitui os demais gates.

## Modelo de solicitação a fornecedor

Enviar sem segredo ou dado pessoal:

- identificação da FraldaCycle e escopo do piloto em Belo Horizonte;
- pedido de proposta comercial sem aceite automático;
- documentação de API, sandbox, tarifas, limites, SLA e suporte;
- webhooks, idempotência, reconciliação, estorno, disputa e exportação;
- privacidade, suboperadores, localização, retenção, eliminação e saída;
- declaração de que nenhuma produção será ativada antes da homologação.

## Registro mínimo de evidência

Cada evidência privada deve gerar uma referência pública contendo apenas:

- área e tarefa;
- versão do código/configuração;
- ambiente isolado utilizado;
- data e resultado;
- função de quem executou e de quem revisou, sem publicar dado pessoal desnecessário;
- achados por severidade;
- decisão `aprovado`, `reprovado` ou `bloqueado`;
- próximo passo e prazo.

Nunca registrar senha, token, chave, documento bruto, endereço completo, dado infantil, extrato identificável ou URL privada.

## Gate final

O lançamento continua proibido enquanto qualquer área estiver `waiting-human-or-external`, faltar evidência, existir achado crítico/alto aberto, houver mitigação média ausente, o item 12 for tratado como decidido sem nova deliberação ou `finalDecision.launchAuthorized` permanecer falso. A atualização do manifesto deverá ocorrer em PR próprio, com evidência revisada e sem reescrever o histórico.
