# FC-465 — contrato de manifesto para backup assimétrico

Este pacote prepara um contrato técnico **inativo** para uma futura migração do
arquivo simétrico legado `.dump.fcenc` para um arquivo OpenPGP `.dump.fcpgp`.
Ele não altera o runner, o uploader, o workflow privado, os Secrets nem a
restauração atualmente instalada.

O manifesto canônico vincula formato, finalidade, repositório privado, SHA
público revisado, execução/tentativa do GitHub, projeto Supabase-BR,
fingerprint OpenPGP destinatário, destino App Folder, instante UTC, nome do
arquivo e hashes/tamanhos do dump e do ciphertext. Campos extras, ordem JSON
diferente, caminhos, valores fora dos limites e substituição do artefato são
recusados.

A assinatura é Ed25519 e sua chave pública precisa ser confiada por um canal
separado. Esta entrega comprova somente validação do contrato com dados
sintéticos. Ela não define ainda a custódia da chave privada de assinatura, não
autoriza que essa chave seja colocada no executor e não prova a custódia da
chave privada OpenPGP de recuperação.

Antes de integrar ao runner ainda são obrigatórios:

1. decidir e revisar a origem da assinatura sem expor chave privada;
2. implementar cifra e empacotamento em streaming com limites;
3. manter leitura/restauração do formato AES-256-GCM legado;
4. adaptar upload/releitura remota para ciphertext, manifesto e assinatura;
5. executar restauração PostgreSQL 17 isolada a partir da cópia remota;
6. homologar custódia, rotação, revogação e recuperação independente.

Até essas provas, o runner continua usando apenas o formato legado e o projeto
permanece **NO-GO**.
