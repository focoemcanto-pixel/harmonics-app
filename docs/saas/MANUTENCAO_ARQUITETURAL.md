# Harmonics — Registro central de manutenção arquitetural
Atualizado em 02/12/2026 (Bahia). Complementa o checklist SaaS em [STATUS.md](./STATUS.md), sem substituir as pendências históricas. Esta é a fonte de acompanhamento das intervenções recentes de repertório, automações e escalas.

## Contrato de manutenção
- Antes de alterar: identificar domínio, fluxo original, fonte de dados, permissões, componentes compartilhados e testes existentes.
- Não duplicar regras de negócio, cron, envios ou fontes de dados. UI apresenta; políticas puras em lib; autorização real no servidor e escopo por workspace.
- Mudança visual não concede acesso. Não ampliar permissões existentes, especialmente quando o titular limita destinatários.
- Toda alteração tem PR pequeno, testes persistentes, build de preview, homologação autenticada no fluxo afetado e smoke dos fluxos compartilhados. Produção só após confirmação da versão ativa e possibilidade de reversão.
- Não confundir merge, upload de versão e deploy. Sem homologação, registrar como pendente. Não alterar dados nem realizar disparo real como teste.
- Refatorar incrementalmente; evitar reescritas e mudanças simultâneas. Atualizar este registro a cada conclusão com evidência, PR e versão publicada.

## Fila priorizada
| ID | Prioridade | Estado | Pendência e critério de conclusão |
|---|---|---|---|
| ARCH-01 | P0 | Em validação | Proteger player original e importador: regressão #877 revertida em #878; versão 3934 publicada e testes lógicos/smoke públicos realizados. Homologar reprodução autenticada iPhone, importação integral, navegação e referências sem afetar repertório existente. |
| ARCH-02 | P1 | Preparado nesta branch | Extrair lógica de cobertura do botão Escala para lib/escalas/coverage-policy.mjs e testes permanentes. Preservar as cores, o comportamento e o escopo de #879. Build e homologação por perfil ainda necessários. |
| ARCH-03 | P1 | Pendente | Consolidar equivalência e cobertura de instrumentos: há normalizadores em lib/templates-escala/templates-escala-match.js, lib/scale/template-matcher.js, componentes/eventos/EventoEscalaTab.js e nova política. Testar voz por gênero, aliases, funções repetidas, formações, reservas, serviços sem roles e dados legados antes de migrar cada consumidor. Não mudar a semântica de confirmação de presença. |
| ARCH-04 | P1 | Pendente | Permissões configuráveis, escopadas por workspace: remover IDs fixos do indicador, importação e curadoria quando houver capacidade específica gerenciável. Manter autorização de servidor e exatamente os usuários atualmente autorizados (Heber, Foco em Canto e admins para indicador; importação/curadoria têm regras próprias). Não usar simplesmente qualquer gestor como substituto. Testar revogação, perfil comum e isolamento entre workspaces. |
| ARCH-05 | P0 | Pausado pelo titular | Régua D-15/D-7/D-4/D-1: corrigir seleção de ruleId no motor agendado (hoje runScheduledAutomation não repassa a regra ao executeAutomationEvent), identificar/eliminar disparo legado na visita ao portal e conferir deduplicação por etapa. Só depois cadastrar novas regras. Não ativar enquanto pausado. |
| ARCH-06 | P1 | Pausado pelo titular | Confirmação de envio externo separada de repertório finalizado; token autorizado, registro de canal/data, sinalização ao gestor, suspensão de lembretes sem liberar estudo para músicos, possibilidade de reativação administrativa. Depende de ARCH-05 e retomada explícita. |
| ARCH-07 | P1 | Parcial | Aviso de revisão liberada: regra e template existentes ativos; texto atualizado no workspace com link direto. Alinhar defaults/fallback de código, validar token ausente e testagem sem WhatsApp real. Não sobrescrever templates personalizados. |
| ARCH-08 | P1 | Preparado nesta branch | Incluir testes de importação, autorização, aviso aos músicos e cobertura de escala em npm test; ampliar regressão do player e CI/preview. Execução completa do CI/build ainda não comprovada. |

| HOME-01 | P1 | Em validação | Home premium: busca na agenda autorizada, saudação Bahia, próximo evento, semana, preparação, Live, suporte WhatsApp existente e atenção operacional restrita. Sem cachês, alterações no player ou disparos. Validar build e experiência autenticada por perfil. |

| PERF-01 | P1 | Em validação | Performance do portal: fase 1 elimina leitura redundante de sessão e sondagem pesada, adia abas secundárias e mede bootstrap/auth/dashboard/ready. Sem cache de dados privados ou alteração no player. Build e comparação autenticada iPhone ainda necessárias. Fases seguintes: shell, atualização não bloqueante, retomada, redução de payload. |

| PROFILE-01 | P1 | Em validação | Perfil compacto, trajetória pessoal (sem agenda sintética), avatar de contato privado e compartilhável por chave workspace/contact. Upload/remove somente pelo titular autenticado, JPEG 512px/256KB, bucket novo provisionado explicitamente em homologação. Sem alteração das escalas, player, permissões existentes ou dados de produção. Validar upload real, iPhone, isolamento de tenants e regressão antes de publicar. |

| REALTIME-01 | P1 | Em validação | Canal privado por agenda ou contato, apenas sinal de invalidação, sincronização serializada sem desmontar tela, retomada e fallback limitado. SQL em revisão (não aplicado); homologar acesso, revogação, conexão, volume e player. Escopo inicial: portal membro; notificações push, demais portais e atualização do editor de repertório ficam em etapas próprias. |

| AVAIL-01 | P1 | Em validação | Bloqueio de dia/período por contato; perfil, seleção e sugestões da escala, checagem server-side pré-save e pré-envio. Preserva vínculos confirmados e indica conflitos. Flag desativada; SQL candidato e testes isolados pendentes. |

| PERF-02 | P0 | Em validação | Shell compartilhado na hidratação e carregamento de dados, navegação após auth sem bloquear a tela, módulos de escala/resumo/tour sob demanda, sobreposição das consultas RLS de identidade, hidratação de escalas concorrente com as demais consultas e reaproveitamento de eventos no endpoint. Sem persistência privada ou mudanças no player. Medir tempo até shell e ready; comparar iPhone autenticado antes de liberar. |

| SHARE-01 | P1 | Em validação | Open Graph nativo e imagens genéricas para cliente, membro, repertório, PDF e convite. Preserva URLs/tokens existentes; apresentação do PDF usa o mesmo proxy. Sem dados pessoais nos metadados. Homologar build OpenNext, crawlers, links legados, PDF e WhatsApp antes de publicar. |

## Ordem de execução
1. Homologar o que já está publicado/mesclado (#878/#879), incluindo perfis permitidos e membro comum.
2. Concluir extração/testes desta branch (ARCH-02/08), depois normalizador e capacidade configurável (ARCH-03/04) em PRs independentes.
3. Alinhar defaults da revisão (ARCH-07).
4. Retomar ARCH-05/06 somente após autorização explícita; não enviar em produção durante a homologação.

Escopo: registro das pendências observadas nas últimas intervenções, não uma auditoria completa de segurança ou de todo o SaaS. Os itens anteriores continuam no STATUS.md. 
