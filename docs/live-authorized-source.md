# Fonte autorizada de letras e cifras — Harmonics Live

O conector é desativado por padrão. Não há fornecedor externo contratado ou habilitado.

Antes de configurar, o responsável precisa verificar documentalmente que a licença específica permite armazenar integralmente os materiais de forma permanente e compartilhá-los com a equipe em atividades comerciais no Brasil, incluindo traduções e arranjos. A declaração do fornecedor no JSON não substitui essa verificação. Não utilizar APIs não licenciadas ou scraping de páginas de letras/cifras.

Variáveis privadas do servidor:
- LIVE_AUTHORIZED_CATALOG_WORKSPACE: ID exato do workspace autorizado.
- LIVE_AUTHORIZED_CATALOG_URL: endpoint HTTPS fixo, controlado e revisado pelo operador (não configurável pelo cliente).
- LIVE_AUTHORIZED_CATALOG_TOKEN: token opcional de leitura.
- LIVE_AUTHORIZED_CATALOG_SIGNING_SECRET: segredo aleatório exclusivo de pelo menos 32 caracteres, obrigatório para habilitar a fonte; nunca expor ao cliente.

O endpoint deve retornar application/json, sem redirecionamentos, até 2 MB, com schema harmonics-authorized-music-v1 e array songs. Cada registro contém title, artist, videoId opcional, lyrics e/ou chords, rights.license, rights.provider, rights.evidence, rights.permanentStorage=true, rights.commercialTeamUse=true. Não incluir conteúdo sem autorização comprovada.

O fluxo consulta somente após clique de um administrador/gestor autorizado, compara referências conhecidas ou título+artista exatos, pula conflitos e materiais já salvos, e cria sugestões locais para conferência e aprovação. O armazenamento usa o mesmo fluxo de aprovação em lote já existente. A procedência aparece na revisão e é gravada em source_provenance com origem, evidência, hashes, aprovador e horário. Recibos assinados vinculam a sugestão ao workspace, evento, usuário, música e tipo e expiram em 24 horas. Edições preservam a procedência original. Arquivos próprios têm origem declarada pelo usuário; materiais históricos sem origem continuam sem atribuição. Antes de ativar um fornecedor, verificar se ele exige exibição de atribuição adicional ou outras condições contratuais.

Não é um adaptador oficial Musixmatch, LRCLIB ou Cifra Club. A fonte deverá implementar esse contrato ou ser adaptada após verificação dos termos. Não há obrigação de usar uma fonte paga.