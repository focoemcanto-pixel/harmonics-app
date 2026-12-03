# Harmonics Smart Links — fase 1

Padrão: Next.js 16 Metadata API, Open Graph, ImageResponse nativo. Cinco artes genéricas de 1200 × 630 prerenderizadas, sem banco, fontes externas ou dados pessoais. Preservar manifest, middleware, player, autenticação, tokens, PDF proxy, regra de automação e landing comercial. Nara usa os endereços atuais, que recebem metadados automaticamente.

Privacidade: não inserir nome, data, endereço, valores, token ou conteúdo musical nos metadados. Data só no texto explícito do compartilhamento. Não colocar token em canonical/og:url. Noindex não é autorização. Não enviar links reais a depuradores externos. O HTML privado original não é alterado por esta fase.

PDF: /cliente/[token]/pdf mostra apresentação genérica e botão para o MESMO proxy. Não consulta/gera PDF ao carregar; não altera o URL salvo. Botão Baixar PDF permanece direto. Compartilhar PDF usa Web Share/clipboard apenas para URLs reconhecidas. Alerta de envio final usa a apresentação e título com data; fallback para URL anterior se token não compatível. Nenhum reenvio.

Gate: build Next/OpenNext; npm test; PNGs e tags HTML para UA normal/WhatsApp/Meta usando links sintéticos; manifest/login/deep links do membro; portal, review, repertório, PDF original e invalid token. Confirmar que apresentação não invoca gerador. Testar WhatsApp real sem disparar mensagens a clientes. WhatsApp pode guardar cache ou desabilitar previews. Rollback por versão anterior, sem migração. Não publicar antes dos gates.
