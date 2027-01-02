# Harmonics Administrativo MCP

O plugin privado chama o Site existente. O Site verifica o usuário do ChatGPT
antes de encaminhar solicitações assinadas para `POST /api/internal/harmonics-mcp`.
O servidor nativo verifica o corpo assinado e o vínculo com o proprietário ativo
do workspace. O catálogo do Site não concede permissões no Harmonics.

| Runtime | Configuração |
| --- | --- |
| Site | `OWNER_SUB_SHA256` e `OPERATION_SECRET` em Secrets |
| Site | `OPERATION_ENDPOINT` aponta para `https://app.bandaharmonics.com/api/internal/harmonics-mcp` |
| Harmonics | `HARMONICS_MCP_OPERATION_SECRET` configurado por canal de segredos |
| Harmonics | `HARMONICS_MCP_OWNER_SUB_SHA256`, `HARMONICS_MCP_WORKSPACE_ID` e `HARMONICS_MCP_ACTOR_ID` identificam o vínculo provisionado |

A ponte permite diagnóstico, leitura de disparos, pesquisa de contratos,
consulta de serviços e pagamentos, prévia de revisão e estado das versões. A
prévia usa o documento nativo e exige total comercial confirmado quando o pedido
altera serviços, adicionais, data ou local. Ela informa os pagamentos confirmados
do contrato e compara o saldo em centavos. Ainda pode haver conciliação financeira
no painel quando o valor contratado muda. O log de atividade guarda operação,
ator, resultado e identificador da chamada.

A geração de um link de nova assinatura, a efetivação e o envio ao cliente
dependem da integração da aprovação da Nara com o commit idempotente no servidor.
As operações legadas de escrita e envio requerem adaptadores para os serviços
nativos e homologação em dados controlados antes da ativação conjunta.

Execute os testes de autenticação e prévia com
`node --import ./tests/helpers/register-alias.mjs --test tests/harmonics-mcp.test.mjs`.
