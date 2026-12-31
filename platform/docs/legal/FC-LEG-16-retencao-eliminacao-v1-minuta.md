# FC-LEG-16 — Política de Retenção, Eliminação e Preservação Legal — minuta v1

**Estado:** pré-operacional. A tabela distingue decisões internas já registradas de propostas ainda sem decisão; prazos internos não são prazos gerais impostos pela lei. Execução e prova técnica continuam pendentes.

## Princípios
Reter pelo período mínimo necessário à finalidade, obrigação legal ou exercício regular de direitos, com prazo, marco inicial, sistema, operador, responsável e prova de eliminação por categoria. Exceções exigem justificativa e data de revisão, nunca retenção indefinida automática.

## Tabela-base

| Categoria | Prazo / evento | Estado interno |
|---|---|---|
| Cadastro incompleto | 24 horas após abandono | Decidido internamente (#4) |
| Data de perfil infantil removido | Expurgo operacional imediato; backups até 30 dias; encerramento etário aos 13 anos | Decidido internamente (#7, #17; PRIV-01) |
| Evidência minimizada de aceite familiar | Somente versão/hash durante a conta e por até cinco anos após encerramento | Decidido internamente (PRIV-04) |
| Histórico mínimo de alteração de perfil | 12 meses, sem valores anteriores | Decidido internamente (#24) |
| Foto de entrega | 30 dias após confirmação; disputa até 90 dias após decisão | Decidido internamente (#40) |
| Documento de disputa familiar | Até 30 dias após decisão | Decidido internamente (#25) |
| Cópia de certidão de entregador | Até 30 dias após verificação humana | Decidido internamente (#41) |
| Artefato de exportação | Disponível por sete dias | Decidido internamente (#15) |
| Logs técnicos | Proposta de 30 dias; IP integral até sete dias e depois mascarado | Proposta; decisão pendente |
| Eventos individuais de marketing e navegação | Proposta de 30 dias para eventos; navegação autorizada até 90 dias | Proposta; decisão pendente |
| Registros financeiros | Proposta de cinco anos | Proposta; análise contábil/jurídica e decisão pendentes |
| Conta adulta, endereço, suporte, transações e registros de fornecedor | Sem prazo único consolidado | Inventário e decisão por finalidade pendentes |

Detalhes, fundamentos e limites estão em [docs/privacy-retention-decision-register-2026-12-30.md](privacy-retention-decision-register-2026-12-30.md). Prazos internos não certificam conformidade nem autorizam processamento ou exclusão real.

## Eliminação e backup
A eliminação abrange banco principal, objetos, cache, CDN, filas, índices, exportações e fornecedores conforme aplicável. Backup não pode restaurar dados apagados como ativos: manter lista de exclusões e reaplicar antes de reativar ambiente. Registrar job, escopo, resultado, falhas, tentativas e confirmação de fornecedor. Em certidões, prazo conta da verificação humana, não do vencimento documental.

## Preservação excepcional
Litígio concreto, obrigação legal ou ordem válida podem exigir retenção limitada. Registrar caso, fundamento, dados, responsável, prazo e revalidação periódica; acesso restrito. Não criar exceção genérica para conservar tudo. Cumprir dever de informação quando aplicável.

## Controles e gates
Auditoria periódica, métricas de exclusão, teste de restauração e purga, monitoramento de falhas, revisão de prazos por jurídico e contabilidade. [INVENTÁRIO REAL — PENDENTE]; [FORNECEDORES — PENDENTES]; [EVIDÊNCIA DE PURGA — PENDENTE].