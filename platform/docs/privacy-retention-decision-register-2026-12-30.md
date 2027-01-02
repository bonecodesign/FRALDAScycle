# Registro de retenção por categoria — FraldaCycle
**Data:** 30/12/2026. **Estado:** consolidação de decisões internas e propostas; não ativa coleta ou expurgo e não certifica conformidade.

As decisões abaixo refletem regras internas de produto. Um prazo aprovado pelo fundador não significa que a lei imponha esse mesmo prazo. A execução depende de inventário real, controles e comprovação por sistema/fornecedor. Não executar purga ou alterar retenção de produção por este registro.

O plano técnico legado `FC-CLOSURE-RETENTION-1` e o campo de código `approvedGeneralRules` contêm valores padrão para várias classes. O nome do campo e a presença desses números no código não bastam para demonstrar aprovação do fundador por categoria. Este registro considera decididos somente os intervalos associados a decisão explícita; os demais permanecem propostas até decisão rastreável. Nenhum valor autoriza execução de expurgo.

| Categoria | Prazo / evento | Estado | Base e pendência |
| --- | --- | --- | --- |
| Cadastro familiar incompleto | 24 h após abandono | Decidido internamente | Decisão de produto #4. Comprovar execução no runtime antes de ativação. |
| Data de nascimento e emoji infantis | Enquanto o perfil estiver ativo; apagar do banco operacional na remoção e no encerramento aos 13 anos | Decidido internamente | Decisões #5–7 e PRIV-01. Expurgo em cópias e restauração sem ressuscitar perfil não comprovados. |
| Evidência de consentimento infantil | Durante a conta e por até 5 anos após encerramento; somente versão/hash | Decidido internamente | PRIV-04 (30/12/2026). Prazo interno, não prazo geral imposto pela lei. Vencimento, eliminação e restauração ainda sem prova. |
| Histórico minimizado de alteração de perfil | 12 meses, sem valor anterior | Decidido internamente | Decisão #24. Inventariar notificações antigas que possam conter emoji e definir tratamento antes de ativação. |
| Cópia de backup após remoção | Até 30 dias; dado removido não pode voltar ativo ao restaurar | Decidido internamente | Decisão #17. Retenção externa e restauração com reaplicação de exclusões não comprovadas integralmente. |
| Foto de entrega | Até 30 dias após confirmação; em disputa, até 90 dias após decisão | Decidido internamente | Decisão #40. Execução em storage/fornecedor ainda precisa de prova. |
| Documento de disputa familiar | Até 30 dias após decisão | Decidido internamente | Decisão #25. Acesso restrito e eliminação real precisam de prova. |
| Cópia de certidão de entregador | Até 30 dias após verificação humana | Decidido internamente | Decisão #41. Necessidade e proporcionalidade, armazenamento e descarte seguem gates aplicáveis. |
| Artefato de exportação | Disponível por 7 dias | Decidido internamente | Decisão #15. Geração e armazenamento real permanecem desligados. |
| Logs técnicos e IP | Proposta de 30 dias; IP integral até 7 dias e depois mascarado | Aprovado provisoriamente em 02/01/2027 | Confirmar necessidade por finalidade e sistemas; não presumir validade jurídica uniforme. |
| Eventos individuais de marketing e navegação | Proposta de 30 dias para eventos; navegação autorizada até 90 dias | Aprovado provisoriamente em 02/01/2027 | Confirmar escopo e necessidade, mantendo consentimento separado e revogável. Faixa etária permanece apenas interna. |
| Registros financeiros | Proposta de 5 anos | Aprovado provisoriamente em 02/01/2027 | Requer identificar obrigações efetivas e validação contábil/jurídica antes de decisão final. Não usar como prazo genérico para todos os dados. |
| Conta adulta, endereço, suporte, transações e registros de fornecedor | Sem prazo único consolidado | Falta inventário e decisão por finalidade | Separar obrigações operacionais/financeiras, disputa e direitos; não aplicar retenção global nem purga automática. |

## Aprovação provisória em 02/01/2027

O fundador aprovou o pacote como diretriz interna provisória, sujeito à validação jurídica e contábil, com implementação e testes exclusivamente isolados e sem excluir dados reais. Registro na issue #339, comentário 8305356756. O planejador existente incorpora os cinco prazos numéricos como metadados imutáveis e mantém executionAllowed e automaticErasureAllowed falsos. Os valores legados não autorizam execução. Os marcos iniciais e categorias sem prazo consolidado exigem complementação. Nenhum expurgo foi implementado por esta alteração.

## Complementação pendente

Decidir em conjunto, depois de completar o mapa finalidade × dado × sistema × operador × marco inicial:
1. logs técnicos/IP;
2. eventos individuais de marketing/navegação;
3. registros financeiros (após análise contábil e das obrigações concretas);
4. dados de conta adulta, endereço, suporte, transação e fornecedor após encerramento.

Até essa decisão e as provas técnicas aplicáveis, o estado da matriz permanece inalterado.