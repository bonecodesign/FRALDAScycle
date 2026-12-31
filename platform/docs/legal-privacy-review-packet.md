# Pacote para revisão jurídica e de privacidade

Este documento reúne temas para análise e eventual consulta profissional quando isso for necessário. Conforme o marco de governança de 30/12/2026, o fundador é o único aprovador das diretrizes internas; a consulta profissional não é um gate geral automático nem substitui a decisão interna. O conteúdo não constitui parecer jurídico e não autoriza ativação.

## 1. Dados infantis

- Confirmar base legal e necessidade de coletar data de nascimento.
- Validar limite de idade, encerramento aos 13 anos e avisos prévios.
- Confirmar eliminação operacional, auditoria sem data e expiração de backups em até 30 dias.
- Revisar exportação de datas ativas e direitos do responsável.
- Validar que suporte não receba fotos, documentos ou dados de saúde infantis.

## 2. Responsável e consentimentos

- Validar idade mínima de 18 anos, CPF, endereço e autodeclaração.
- Aprovar Termos de Uso e Política de Privacidade versionados.
- Confirmar fluxos de mudança de termos, retirada de consentimento, exportação e exclusão.
- Revisar recuperação excepcional de conta, prova de vida e retenção dos arquivos.

## 3. Pagamentos e Premium

- Confirmar contrato, split, taxas, reembolso, chargeback e responsabilidade financeira do Asaas.
- Resolver a lacuna de titularidade real do cartão: comparação de CPF não comprova titularidade.
- Validar tokenização, retenção de dados e cobrança recorrente de R$ 14,90.
- Revisar comunicação de falhas, carência e cancelamento.

## 4. Marketplace e logística

- Validar ranking por idade aproximada, distância e disponibilidade auxiliar.
- Confirmar que fontes públicas não substituem dados oficiais do fabricante.
- Revisar termos de uso de Google Maps, cache, geocodificação e retenção.
- Validar responsabilidades, seguros e tratamento de dados no transporte.

## 5. Marketing, cookies e suporte

- Validar consentimento separado para promoções e medição de abertura/cliques.
- Revisar banner de cookies e precedência entre preferência local e da conta.
- Aprovar mascaramento, acesso emergencial, marca-d’água e retenção de chamados.

## 6. Certidões de entregadores e doações institucionais (P-01/P-02)

Registro técnico de 08/11/2026: [P-01/P-02 — prontidão e gates](p01-p02-technical-readiness-2026-11-08.md). A [PR #215](https://github.com/bonecodesign/FRALDAScycle/pull/215) foi posteriormente integrada (estado conferido em 13/12/2026); os testes PostgreSQL continuam sendo evidência sintética. A integração não aprova retenção, descarte real ou operação institucional.

- **P-01:** deliberar fundamento e minimização de retenção de cópia de certidão; confirmar prazo de até 30 dias a partir da verificação, independência em relação à validade do emissor e tratamento de documentos legados sem decisão histórica datada. A migração técnica recusa esses legados, sem presumir datas.
- **P-01:** aprovar conservação mínima de comprovação opaca sem dados da certidão, proteção da auditoria, exclusão do objeto e referências criptográficas, prova independente, correção de falhas do provedor e retenção nas cópias de segurança. Não confundir recibo de teste com prova de purga em armazenamento real.
- **P-02:** revisar responsabilidades de doador/instituição, retirada direta combinada sem comissão ou frete da plataforma, ausência de entregador e de cobrança/repasse logístico, e isolamento em relação a vendas e trocas com frete.
- **Governança:** exige decisão interna expressa do fundador e evidências operacionais para cada ativação aplicável. Consulta profissional poderá ser feita quando houver necessidade específica; não inferir decisão, parecer ou aceite a partir do CI.

## Evidências técnicas anexadas

- `docs/family-profile-foundation-beta.md`
- `docs/decisions/FC-DEC-2026-10-22-dados-infantis-retencao.md`
- `docs/decisions/FC-DEC-2026-10-23-conta-premium-privacidade.md`
- `docs/decisions/FC-DEC-2026-10-30-premium-recorrencia-asaas.md`
- `docs/manufacturer-availability-production-runbook.md`
- `docs/provider-operational-configuration.md`

## Critério de encerramento

O NO-GO permanece enquanto faltarem decisões internas do fundador e evidências operacionais necessárias para a frente correspondente. Aprovação profissional não é requisito geral criado por este pacote; quando houver consulta profissional específica, registrar seu escopo e resultado sem tratá-la como aprovação do fundador.

## Atualização de evidências para revisão profissional — 13/12/2026

- O PR #424 (FC-529) foi integrado em 12/12, com CI 5/5 e 1.902 testes aprovados. A consulta histórica agregada de homologação consta no registro do PR; não repetir nem inferir ausência de dados em produção. O inventário é somente leitura, limitado às três fontes descritas em `docs/child-legacy-metadata-readonly.md`.
- O pacote formal continua sendo `docs/approval-packets/01-privacidade-dados-infantis.md`, com PRIV-01 a PRIV-07 pendentes de revisão humana no quadro `config/cross-functional-decision-gates.v1.json`. As minutas LEG-01 a LEG-30 estão em `docs/legal/`; existência do arquivo não significa texto final ou parecer aprovado. Não reabrir deliberações internas do fundador.
- Os requisitos 26, 27, 28, 31, 32, 33 e 46 continuam bloqueados; o 45 continua parcial. CNPJ, identificação da controladora, revisão profissional, contratos, retenção e comprovação operacional permanecem condicionantes. Não ativar coleta, publicar minutas, alterar Supabase ou promover a matriz.
\n\n## Estado vigente — 31/12/2026\n\nA seção de atualização de 13/12 registra o estado histórico daquela data. Desde então, PRIV-01, PRIV-02, PRIV-04, PRIV-06 e PRIV-07 receberam decisões internas do fundador e foram registradas nos PRs #559, #560, #561 e #562. Não devem ser descritas como pendentes de aprovação profissional. Permanecem em vigor os bloqueios operacionais e probatórios indicados nas decisões e na matriz; esta atualização não aprova os prazos técnicos ainda pendentes, não ativa coleta nem altera o estado da matriz. Para períodos por categoria, prevalece `privacy-retention-decision-register-2026-12-30.md`; o consentimento infantil aprovado limita-se à versão/hash por até cinco anos após encerramento.\n