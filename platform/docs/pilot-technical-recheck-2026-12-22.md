# Reexecução técnica do piloto — 22/12/2026

## Resultado

Três evidências técnicas antes pendentes foram reclassificadas com base em execução rastreável do navegador e do PostgreSQL local descartável:

- `publish-search-negotiate`: publicação sintética concluída, moderação local, busca pelo mesmo anúncio e início de transação por comprador fictício distinto;
- `keyboard-check`: oito etapas percorridas por eventos reais de teclado no Chromium;
- `device-matrix`: 32 combinações de etapa e viewport verificadas em 320, 375, 768 e 1280 px.

As provas vêm da PR #304 (CI 44193763114) e da reexecução posterior na main pelo job `browser-postgres` 154893598471 do run 50222267229. A CI desta alteração deve executar novamente os mesmos gates antes da integração.

## Limites preservados

- dados exclusivamente sintéticos e serviços apenas em loopback;
- nenhuma integração externa, cobrança, transação real ou acesso público;
- a matriz de viewports não equivale a aparelhos físicos;
- leitor de tela humano continua pendente;
- responsável e substituto de rollback continuam pendentes de aceite humano;
- `humanValidationComplete=false` e `launchAuthorized=false`.

Assim, o preflight técnico passa de 16/21 para 19/21, mas o piloto continua **NO-GO**. Esta atualização não altera a matriz formal de 70 requisitos.
