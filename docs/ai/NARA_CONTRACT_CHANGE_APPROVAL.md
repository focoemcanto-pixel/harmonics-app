# Nara · Alterações contratuais

A seção de homologação fica no Inbox WhatsApp existente. Em build de teste, defina `NEXT_PUBLIC_NARA_CONTRACT_CHANGE_PREVIEW=true`. A seção aparece para o papel proprietário. A interface usa exclusivamente o cenário fictício e simula revisão e entrega em memória.

## Fluxo

1. O adaptador MCP recebe a referência da mensagem e a alteração solicitada. O servidor precisa resolver o vínculo autenticado da mensagem com cliente, workspace, evento e contrato. O modelo recebe só o total comercial, a diferença e os itens cobrados.
2. A proposta usa a formação da cerimônia, o adicional oficial de receptivo e a personalização por músico. Em extensão de receptivo assinado, a diferença mantém a base negociada. Solicitações sem dados de disponibilidade, margem, logística ou composição da contratação anterior ficam para conferência.
3. Uma solicitação pendente recebe decisão exclusiva do proprietário. Edição cria outra revisão e exige nova decisão. A reserva de execução é atômica e registra a versão aprovada.
4. O executor revalida contrato, assinatura, evento, destinatário e pagamentos. O adaptador de revisão usa o gerador nativo de documentos. A entrega só recebe um link depois da verificação da revisão. Falhas ambíguas ficam para conferência, com fase registrada, sem reenvio automático.

## Validação e dependências de homologação integrada

A suíte usa acessórios fictícios para contrato, pagamento, autenticação MCP, publicação da revisão e recibo de envio. A persistência D1 é exercitada em SQLite com a migration da candidata. O caminho de testes visual usa o mesmo componente do Inbox.

Para homologar a infraestrutura conectada, é preciso ligar a referência autenticada do turno MCP/ABA ao cliente de teste e ao contrato fictício, e ligar a fila ao proprietário autenticado. A função de commit do adaptador deve verificar a operação aprovada e a versão, revalidar condições financeiras e executar a RPC nativa `create_contract_revision` com idempotência durável. A ponte WAHA deve confirmar o destino e o recibo da mesma operação. A candidata não cadastra vínculos ou serviços, modifica o D1 em uso, assume que o contato autorizado no WhatsApp representa um contrato, nem configura credenciais ou autorizações para a operação real.

O fluxo de pré-contratos e a aprovação genérica do Inbox permanecem independentes desta candidata.
