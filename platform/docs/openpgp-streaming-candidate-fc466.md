# FC-466 — candidato OpenPGP em streaming

Componente inativo que usa o processo GnuPG para ler o dump diretamente do
disco e publicar um ciphertext `.dump.fcpgp`, sem carregar dump ou ciphertext
inteiros na memória do Node.js. A chave privada de recuperação é recusada no
ambiente de cifra; somente a chave pública e o fingerprint exato são aceitos.

O componente exige aprovação explícita não produtiva, repositório privado,
SHA fonte e contexto de execução. Confere o checksum do dump antes e depois da
cifra, limita saída dos subprocessos, usa diretório temporário privado,
publicação sem sobrescrita e sidecar SHA-256. Ele retorna os campos necessários
ao manifesto FC-465, mas **não assina nem envia o manifesto**.

Não está integrado ao runner, uploader ou workflow. O formato AES-256-GCM
legado permanece intocado. Ainda faltam decisão/custódia da chave de assinatura,
assinatura do manifesto, upload/releitura dos três componentes, restauração
remota e autorização formal antes de qualquer dado real.
