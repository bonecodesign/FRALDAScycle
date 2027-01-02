# Matriz complementar do FraldaCycle

Atualizada em 02/01/2027. Este acompanhamento reúne fundação, identidade, interfaces, arquitetura e validação. Reutiliza os requisitos e acervos existentes. O fundador continua responsável pelas decisões e aceites internos.

## Como ler os resultados

A matriz operacional permanece em [requirements-matrix.json](requirements-matrix.json), com 48/70 requisitos concluídos (68,57%). Esta matriz complementar possui unidades diferentes. Não calcular média entre percentuais de rotas, requisitos, testes ou fidelidade visual.

Cada linha deve registrar escopo, fonte, versão, evidência, estado, pendência, responsável e próximo passo. Os estados de acompanhamento são documentado, implementado, validado tecnicamente, aceito pelo fundador, homologado operacionalmente e pendente de evidência. Eles não formam uma escala percentual automática.

O arquivo [foundation-design-architecture-matrix.json](foundation-design-architecture-matrix.json) conserva os hashes das fontes, 26 critérios visuais e 92 rotas individuais. Estados ausentes ficam como não reavaliados. Não reexecutar provas concluídas sem mudança ou lacuna identificada.

## Setores complementares

| Setor | Evidência existente | Limite do estado atual | Próxima ação | Responsável |
| --- | --- | --- | --- | --- |
| Fundação e autoria | OWNERSHIP.md identifica fundador e titular declarado | Registro interno disponível, formalização externa pendente | Vincular comprovantes de ativos e formalização quando existentes | Fundador |
| Escopo e regras do produto | Matriz de 70 requisitos e decisões existentes | Regras históricas de propostas/reservas divergem das posteriores | Referenciar decisão vigente em cada jornada afetada | Fundador e execução técnica |
| Identidade e ativos de marca | README registra logo e ilustrações aprovadas | Origem registrada, inventário de licença e aceite atual incompleto | Relacionar ativo, prancha, versão e aceite | Fundador |
| Design system | DS-01 a DS-05 da matriz visual | 4 implementados, 1 em validação na fonte | Fechar estados, foco, contraste e comparação visual | Execução técnica e fundador |
| Site | 15 rotas no source.json e ST-01 a ST-05 | Migração histórica relata 16, critério visual em validação | Reconciliar mapa embutido, rotas e contagem histórica | Execução técnica |
| Aplicativo e jornadas | 52 rotas do app no source.json e AP-01 a AP-08 | 7 critérios implementados e 1 em validação, aceite atual ausente | Relacionar telas aos requisitos e às decisões vigentes | Execução técnica e fundador |
| Entregador | 5 rotas courier no manifesto do App | Cobertura histórica, validação física pendente | Vincular jornada de aceite, coleta, prova e histórico | Execução técnica e fundador |
| Administração | 20 rotas no source.json e AD-01 a AD-06 | Manifesto histórico registra 19, 4 critérios implementados e 2 em validação | Reconciliar work-items e validar permissões e estados por tela | Execução técnica |
| Estados, responsividade e acessibilidade | UX histórico e critérios DS-04, AD-06 | Automação histórica concluída, pessoas e dispositivos pendentes | Reutilizar testes e preencher provas físicas e assistivas | Execução técnica e participantes |
| Conteúdo e linguagem | Glossário de confiança no plano de produto | Aplicação integral às telas ainda não reconciliada | Conferir pagamento protegido, entrega e garantias nas jornadas | Fundador e execução técnica |
| Arquitetura e API | architecture/README.md e manifesto de migração | Estrutura documentada, cobertura atual por serviço não inventariada integralmente | Mapear rota → API → serviço → persistência → teste | Execução técnica |
| Banco e migrações | platform/database/README.md | Estratégia documentada e restauração protegida descrita | Vincular migrações e provas existentes aos domínios | Execução técnica |
| Qualidade e integração contínua | Relatórios históricos 56/56, UX 83/83 e 167/167 | Contagens de versões antigas, sem execução nova nesta revisão | Usar resultados atuais por commit sem somar execuções repetidas | Execução técnica |
| Integrações e segurança operacional | Requisitos 2,3,10,12,49,57,59,60 | Acompanhar status na matriz operacional | Vincular evidências externas e pendências dos fornecedores | Fundador e execução técnica |
| Homologação humana e lançamento | Plano de produto e requisito 67 | Dispositivos, leitor de tela, pessoas e liberação pendentes | Completar provas já exigidas e decisão final de lançamento | Fundador e participantes |

## Percentuais que já possuem fonte

| Medida | Resultado registrado | Data e interpretação |
| --- | --- | --- |
| Requisitos operacionais | 48/70 = 68,57% | Matriz consultada em 02/01/2027 |
| Migração histórica do site | 16/16 = 100% | Manifesto de 02/08/2026, contagem a reconciliar com 15 rotas atuais listadas |
| Migração histórica do app incluindo entregador | 60/60 = 100% | Manifesto de 02/08/2026, source.json lista 57 rotas |
| Migração histórica do admin | 19/19 = 100% | Manifesto de 02/08/2026, source.json lista 20 rotas |
| UX/UI automatizável | 100% declarado | Documento de 01/10/2026, escopo anterior a uso real |
| Conformidade visual | 16 implementados e 10 em validação | 26 critérios da matriz visual, nenhum marcado Validado na fonte |
| Aceite visual atual e arquitetura ponta a ponta | Não calculado | Faltam evidências reconciliadas e denominador de aceite |

A ausência de marcação Validado não demonstra ausência de trabalho. Indica que a fonte não registra aquele aceite. A revisão atual leu documentos e manifestos, sem renderizar todas as telas ou executar suas jornadas.

## Sequência de encerramento

1. Reconciliar o inventário com o roteador vigente e manter justificativa para diferenças históricas.
2. Vincular cada rota aos 26 critérios visuais e aos requisitos operacionais aplicáveis.
3. Reaproveitar evidências de testes, capturas e aceites por versão. Pedir somente o que estiver ausente.
4. Fechar comparação visual e aceite do fundador, preservando regras posteriores de negócio.
5. Completar provas humanas e integrações nos gates existentes.
6. Atualizar percentuais de cada conjunto com denominador explícito e registrar autorização final de lançamento.

## Manutenção

Atualizar o JSON e este resumo na mesma alteração. Toda promoção de estado precisa de fonte, data, versão e critério atendido. Mudanças documentais não promovem requisitos operacionais. Não apagar ou reclassificar retrospectivamente evidências históricas. Revisar os itens associados ao trecho de código que mudou.
