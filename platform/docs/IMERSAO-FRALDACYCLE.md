# Imersão FraldaCycle — registro de leitura
## Bloco 01 — 2027-01-01
Leitura documental, sem ativação, testes novos ou alteração funcional.
### Evidências
- README.md (166d60c2d27740f8e1de2ab27663e58673d6dd43): integral; três superfícies do protótipo estático, não confundir com plataforma operacional.
- OWNERSHIP.md (87e2efdc69802544a67eab306048c24193706f3d): integral; titularidade declarada e formalização futura.
- platform/docs/ux-readiness-2026-10-01.md (9c2b9f751eaff8b306e3384180a694971c51b5c2): integral; 83/83 QA e 167/167 testes históricos, não reexecutados.
- platform/package.json (6901c4dfd253a9a6f9125f56ca850aa64651e9f8): integral; Node >=20, ESM, pg 8.22.0, API/site/app/admin, workers, migração, recuperação e gates. Chave worker:courier-wallet-resolutions duplicada com valor idêntico; não corrigida nesta leitura.
- platform/docs/requirements-matrix.json (759ca83d588dd5534e89d60756143c80deb9136e): JSON integral recuperado e processado para contagem e motivos dos 22 pendentes; evidências textuais detalhadas ainda não auditadas integralmente. Atualizado 2027-01-01: 48 concluídos, 11 parciais, 11 bloqueados; piloto 18/21, NO-GO.
- platform/config/cross-functional-decision-gates.v1.json (7ed04aa6fe338db18b0fbc7bc99ca7686fc370be): integral; 21 gates PRIV/FIN/OPS, direção interna não equivale a homologação.
- platform/docs/decisions/FC-DEC-2026-11-03-governanca-juridica-produto.md (ceb269f198bf44ed84170b435c8ffb431d0d0602): integral; decisões numeradas 1–74, com 74 duplicado, e adendos de 30/12. Fundador único na etapa atual; assistente não é aprovador independente. Perfil infantil limitado a nascimento e emoji, desativado; consentimento específico, marketing separado, sem sinal infantil externo. Repasse condicionado à entrega, ocorrência bloqueia; piloto somente fraldas. Referência histórica ao Asaas precisa ser cruzada com decisões financeiras posteriores.
- platform/docs/human-review/FC-GATE-2026-11-09-human-deliberation-board.md (4694bc67ff1bf70e48e81d7fa8a06a4330a3baa3): leitura parcial dos primeiros 12000 caracteres; retomar daí, sem repetir. Conflito documentado entre perfil obrigatório e exceção por encerramento aos 13 anos requer rastrear decisão posterior.
- Issues #339, #229–231, #335 e #38: trechos iniciais consultados; não consideradas leitura integral. #339 separa backup como gate de lançamento de bloqueador imediato do desenvolvimento.
### Estado
Brevo sandbox validado segundo matriz; credencial temporária revogada; limpeza residual e operação real pendentes. Tarifa de processamento de frete atribuída ao cliente; tarifa efetiva desconhecida. Não inferir homologação integral de PagBank/Asaas.
### Retomada
Completar pauta FC-GATE, localizar registro FC-JUR-01–50, marcos e arquitetura detalhada; examinar evidências da matriz por requisito e decisões financeiras recentes. platform/README.md retornou 404. Não repetir os seis arquivos integralmente lidos. Sem percentual global de imersão até inventário do universo documental. Nenhuma alteração de código, banco, credenciais ou fornecedor.

## Bloco 02 — 2027-01-01
- Pauta FC-GATE (blob 4694bc67ff1bf70e48e81d7fa8a06a4330a3baa3): retomada a partir do caractere 12000, com leitura das deliberações PRIV/FIN/OPS e fechamento; alguns trechos longos da tabela PRIV foram abreviados na consulta, portanto não declarar leitura integral literal. 21 direções internas deliberadas, não gates homologados. FIN: sem autocustódia, webhook autenticado + reconciliação ativa, cancelamento pós-pagamento via suporte, reembolso à origem, conciliação diária. OPS: retirada bilateral institucional, horário comercial + plantão crítico, segregação, piloto regional limitado.
- platform/packages/contracts/commercial-rules.js (09bdee0d08a1d18333f83f659fc488568a8cd6bc): integral; 8% venda, 2,5% troca por participante, 5% adicional frete, centavos inteiros e arredondamento. Regra genérica de frete de doação não substitui exceção institucional.
- platform/packages/contracts/premium-rules.js (3158bfabfe069e95e5ee6866035b90d31983d6f4): integral; R$14,90, três anúncios gratuitos, carência 72h, preservação de transações em curso, cancelamento da renovação, sem cobrança neste módulo.
- architecture/README.md (0751be398f4ea8b4878972903c2bcd7d4e3d2d0d): integral; protótipo raiz preservado, implementação em platform/apps, packages, database, infra e docs; oito etapas de migração vertical.
- platform/docs/product-readiness-plan.md (f12aae7b95838c6276bb59383bb4c4ffeacf03d5): integral; PWA, autorização backend, glossário de confiança, cinco participantes por papel, 80% conclusão independente por jornada essencial.
- platform/docs/legal/FC-LEGAL-AUDIT-002-rastreabilidade-fc-jur-e-evidencias-v1.md (35e272e2205cd750f7ced8c6b42d9015e7ce5f40): integral; 50 minutas individuais não localizadas na busca histórica, FC-LEG distinto. 
- PR #222: diff integral e comentários consultados, head e1a21eb3c74a2f6b5eb5b7fe3f20651b1f378ffa; fechada sem merge, substituída por #227 e #235 conforme comentário 6765709194. Consolidação FC-JUR confirma elaboração e aprovação interna condicional, não textos individuais. Caminho da consolidação retorna 404 em main. Não reabrir PR nem reconstruir minutas por inferência.
- platform/docs/approval-packets/02-financeiro-gateway-logistica.md (dd1f1958fc46f5a5040a6def0c71046efc9f510c): integral; atualização 30/12 prioriza PagBank, Asaas reserva; SIP preparado mas não enviado, falta identificação/contato do titular no canal oficial; sem tarifas contratuais. Cliente paga processamento do frete por decisão 26/12, valor desconhecido, item 12 bloqueado.
- platform/docs/codex-fast-track-2026-11-08.md (1f36cfcf4f3d8a8c4bef4acc110e24a3bf712fea): integral; histórico 42/70, depois 48/70; PR #215 integrada, não repetir; plano por evidência individual.
- platform/docs/launch-preparation-runbook.md (f25fe22a743d093580d577c0a18915358b398ed6): integral; 37 tarefas/evidências originais, nove áreas, cinco frentes atuais. PagBank 7/10 experimental: Connect, split, custódia, liberação, devolução e ocorrência da contestação preservados; faltam reversões individuais, resultado definitivo de disputa e conciliação independente. Lalamove falta imagem e evento terminal. Backup: 621 linhas/207 entradas, RPO 60min/RTO 240min metas, não prova integral. Piloto 18/21. Texto histórico de item 12 standby superado quanto ao pagador pela decisão 26/12, não quanto à homologação.
### Retomada
Oito novos arquivos integrais e uma PR examinados. Completar trechos abreviados PRIV da pauta se necessário, inventariar #227/#235 e 30 FC-LEG/7 anexos; procurar originais FC-JUR em fontes autorizadas, sem declarar inexistência. Examinar launch-preparation.v1.json, registros financeiros e logísticos referenciados, arquitetura implementada API/domínio/persistência e marcos cronológicos. Sem testes novos ou mudanças funcionais. Percentual oficial preservado.

## Bloco 03 — 2027-01-01
- PR #227, head 8ab5c33b4433d2493ac3a742cb4ad8728cb53d47: fechada e integrada. Diff de 136224 caracteres processado para inventário de títulos, seções e amostras dos 37 documentos; não leitura integral de cláusulas. FC-LEG 01–12: termos, privacidade, cookies, anúncios, doações, pagamentos, cancelamento, Premium, entregas, entregador, documentos e instituições. 13–19: dados infantis, ROPA, RIPD, retenção, direitos, incidentes, DPA. 20–30: fornecedores, suporte, PI, marketing, fiscal, governança, acessibilidade, piloto, riscos, autoridades e checklist. Complementares: AUDIT-001–005, DEC-001 e MASTER-001. AUDIT-002 já lido no bloco 02, não contabilizar novamente.
- Amostras confirmam minutas pré-operacionais; venda/troca de fraldas lacradas, doação aberta condicionada à aceitação institucional e integridade; Premium sem teste gratuito, destaque identificado e até um por cinco resultados; até cinco perfis infantis, coleta mínima; CNPJ próprio futuro. Conferir cláusulas integrais e versões atuais antes de concluir especialização jurídica.
- PR #235, head 0bfb126aed37f2236ce792296903e7f04cc970a4: fechada e integrada; metadados e inventário do diff conferidos. Pauta FC-GATE blob 4694bc67ff1bf70e48e81d7fa8a06a4330a3baa3: trecho PRIV-05 antes abreviado recuperado integralmente (11000–15000); confirma cinco diretrizes, consentimento específico, preservação da conta e direitos, revisão humana. Ainda não afirmar fechamento literal de todos os trechos abreviados PRIV.
- Busca FC-JUR-37 retornou somente AUDIT-002; originais individuais continuam não localizados, não declarar inexistência.
- platform/config/launch-preparation.v1.json (6cf99ab4a60b0402a2036293adfe5e29fb3f8f16): JSON integral processado, asOf 30/12; nove áreas, 37 tarefas e 37 evidências, todas waiting-human-or-external, referências nulas, NO-GO, lançamento e chamadas externas não autorizados pelo manifesto.
- platform/docs/fc597-neon-lalamove-closure.md (9d1f21f835fa34e107b9b07a5b767cefc9da1f40): integral. PR502–505 comprovam assinatura, deduplicação, correlação e GET COMPLETED/POD SIGNED; imagem POD e evento terminal específico não demonstrados. Laboratório fechado; desvinculação e revogação residual dependem de verificação. Não repetir pedido.
- platform/apps/api/server.js (22185305cddb1e6b658d74d04f404b5dbdac2988): inspeção parcial de imports e início (4500/18237 caracteres); HTTP Node nativo, serviços injetados e handlers por domínio. Retomar corpo após 4500; não inferir persistência auditada.
- platform/tools/pagbank-sandbox-custody-readback.mjs (488f96e77e6b2fba86d0033439bd5a318bcc5e54): conteúdo integral recuperado (4137 caracteres); leitura estática confirma consulta de pedido e split existente, reversões individuais obrigatórias, conciliação independente não comprovada pelo script. Nenhuma chamada externa executada.
### Retomada
Três novos arquivos integralmente examinados/processados (manifesto, FC597, readback); 17 acumulados. PRs #227/#235 inventariadas; aprofundar cláusulas das 30 minutas e seis complementares ainda não lidos integralmente, sem repetir AUDIT-002. Completar API e inventariar domínio/persistência, localizar marcos e registros de chargeback/conciliação. Sem novos testes, sem alteração funcional, sem promoção da matriz.

## Bloco 04 — 2027-01-01
- platform/apps/api/server.js (22185305cddb1e6b658d74d04f404b5dbdac2988): concluída leitura restante 4500–18237. HTTP nativo, telemetria, CORS, health/ready, rate limiting, cadastro, sessões, MFA, controle operacional e aceites, roteamento modular e tratamento de erros.
- platform/apps/api/payment-handler.js (9c10f8c6520c9759e0af58f44cd7ba690435d617): integral; webhook verificado pelo provedor, consulta de intenção, prévia, tokenização, criação idempotente e casos de reembolso/disputa.
- platform/apps/api/operational-control.js (92914c0a24462556a9f6f4662babd963847ea208): integral; oito domínios, pausa confirmada, retomada por proposta nível 3, revisão nível 4 e decisão nível 5. Confrontar com fundador único e diretrizes mais recentes, sem presumir delegação.
- platform/database/migrations/008_payment_intents.sql (f2417177078fb59bff57e1b1f5b5c6e43ec36d14): integral; estados, idempotência, valores em centavos e igualdade de split. Migração histórica, não esquema atual completo.
- platform/database/migrations/010_payment_cases.sql (6a42b7c7c8b7bf2652bc9bbfb0488019340f7217): integral; refund/dispute, estados, referências únicas e vínculo à intenção.
- .github/workflows/pagbank-sandbox-chargeback-readback.yml (7088cff9755f62b637469cf3c8683dba1368bfe8): integral; consulta somente leitura de pedido/split/chargeback existente, vinculação de referência, valor e moeda. Ausência de ID CBKS pode terminar com exit 0 sem prova de conciliação; sucesso de workflow isolado não comprova desfecho. Nenhuma execução nesta rodada. Caminho tools/pagbank-sandbox-chargeback-readback.mjs retorna 404; código está embutido no YAML.
- platform/apps/api/payment-service.js (43d631e5937a1d6fef8e6fbdf43ea9c513a8f0eb): parcial 0–6000/21793; métodos pix/credit/wallet, identidade, composição comercial, fila e execução assistida de reembolso, idempotência e separação carteira/provedor.
- platform/database/payment-repository.js (a9bf77bb6cb907713dbf9e6859012777e65d43d8): parcial 0–6000/46433; reserva/liberação e reembolso de carteira, bloqueio de linha, lançamentos idempotentes, auditoria e fila de reembolso.
### Retomada
Seis leituras integrais adicionais, 23 acumuladas. Continuar payment-service e payment-repository a partir de 6000, runtime, migrações posteriores, evidências efetivas de execução PagBank, 30 FC-LEG e seis complementares ainda pendentes, trechos FC-GATE e marcos. Sem testes novos, alteração funcional ou promoção de status.

## Bloco 05 — 2027-01-01
Leitura integral das 30 minutas atuais em platform/docs/legal, inventário confirmado pela PR #227. Blobs por documento:
- FC-LEG-01: 7d5c30dd00c422090d932e190994beb9dc46d70f
- FC-LEG-02: e800bf3a6f98948c9c73a88cb37749f91533153b
- FC-LEG-03: eb79f04e12c59e35e5cdb0803cc988034a66f8f5
- FC-LEG-04: 6001af37d509088da2f2631e00d4a7b5fbe788f1
- FC-LEG-05: 8f13ec5d033d0878e3c609775bba752c5cc96890
- FC-LEG-06: a3c95c33bf5b94a93d6685a5dca87c7a5f38d128
- FC-LEG-07: e0672d87d4e3f4965212455fa16d5a7f19a4f39b
- FC-LEG-08: deebf46dc3d2c7ce07d3706ba1ab1c1422dd042b
- FC-LEG-09: 1489574aac03cedf7a890fc87e3a2722aeab0263
- FC-LEG-10: c7e0f366831174d168a4e7700c6dfb798e5b31c1
- FC-LEG-11: 6181e2d2b79dd1a44c1817e87a2e93c342ec15d7
- FC-LEG-12: 8f5b07e457c3753fe143a06f585aa067f0e05cd0
- FC-LEG-13: 4b5f5fdc640e694fe1d54b0367d054e569b2013c
- FC-LEG-14: d1cff339a05a7b2a095688dc3b64d024cdddd1c9
- FC-LEG-15: 4b3e71d1791f55bca64e9c744dc3cddebe87b884
- FC-LEG-16: a519f99f50a2b4f618e43f927cc1e10fdfb81482
- FC-LEG-17: 84b89c75f9dd7937cf4e6ab4b74e02ee66aafd02
- FC-LEG-18: 3ebd9b56e1a098815be3491adeb7c75ace2db790
- FC-LEG-19: a7a3610240084d2e07207878d0fbd5ef6e767bdb
- FC-LEG-20: 7ddd4dec92f6595f442c8b661a451732e720db3d
- FC-LEG-21: d6b04fc38a9240129e1992d5f19b5049e209d9fb
- FC-LEG-22: 6c618ea3daad95e5309a8589f9aceecb5ab530a2
- FC-LEG-23: 0e62794b19ae9605ca03d1d1c8c80fb922a048e0
- FC-LEG-24: d7e4b406e46e7b3b889aa3859551229d3cec4d1d
- FC-LEG-25: f375b295ed5fb6f57975c46a6e0bd71b8dd2ddcf
- FC-LEG-26: c82b5bd71234740b4431bb7c6b23085024e77ddd
- FC-LEG-27: cecfe9d6ce4c48600cbed2ece8932243ef02eb3b
- FC-LEG-28: b86cc90154ac5d03eef311e15b2b9675e385bfff
- FC-LEG-29: 933637649dfcd56188cfca21e0ec9710feb244e0
- FC-LEG-30: 76da392295d16de567cf51320fb822e7c890669a
### Síntese e confrontos
- 01–05: cadastro incompleto 24h, anúncios 30 dias, teto 99,99% na minuta (confrontar regra comercial posterior), doação institucional gratuita, cookies opcionais recusáveis. 04 prevê três anúncios ativos no piloto e três unidades comuns/cinco Premium por anúncio; conferir limite Premium vigente.
- 06–10: sem autocustódia, conciliação antes de débito definitivo, reembolso à origem quando possível, Premium 14,90 e carência três dias; Lalamove preferencial, sem retirada comprador/Correios; autonomia real de entregadores.
- 11–15: certidão purgada até 30 dias da verificação humana, recurso distinto cinco dias úteis; instituições verificadas; FC-LEG-13 distingue remoção manual do último perfil e expiração aos 13 anos com relevância geral, resolvendo distinção conceitual anteriormente sinalizada; ROPA 12 atividades hipotéticas, RIPD modelo não concluído.
- 16–20: retenção por categoria; divergência textual entre 02/13 (histórico 12 meses como proposta) e 16 (decidido #24), consultar registro 30/12 antes de consolidar. Exportação 24h, link sete dias, limite antifraude não restringe direitos legais. Incidentes caso a caso; DPA não assinado. Asaas histórico em 20 superado pela prioridade PagBank documentada.
- 21–25: suporte e recurso, licença limitada sem treinamento IA, cache 24h/backups 30 dias, acesso pós-operação sete dias; marketing separado, revogação meta 24h; GMV não equivale receita própria; aprovações profissionais distintas do fundador.
- 26–30: WCAG 2.1 AA meta, piloto BH convite sem dinheiro real, matriz preliminar de riscos, autoridades com prazos legais prevalecentes, checklist NO-GO. Nenhuma minuta vigente ou homologada.
### Retomada
53 arquivos integrais acumulados (23+30). Seis complementares, FC-GATE, serviços financeiros a partir de 6000, runtime, migrações, marcos e logs efetivos PagBank permanecem pendentes. Nenhuma alteração funcional ou teste novo.
