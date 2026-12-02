# Avisos de agenda ao gestor de escalas

A rotina usa a Central de Automações, o WhatsApp do workspace e as reservas existentes de disparo. O novo Cron Trigger (*/5 * * * *) chama uma rota autenticada própria; o cron anterior permanece inalterado.

Configuração privada por workspace: automation_rules com event_type schedule_manager_alerts, recipient_type member, key schedule_manager_alerts:<contact UUID>, is_active true, days_before 20, send_time 09:00 e canal WhatsApp existente. O UUID do destinatário não é incluído no código. Antes de cada envio a rotina confirma o contato ativo, músico, com can_manage_schedules e can_view_all_events, e reconfirma status/escala/ativação da regra. Desativar a regra na Central interrompe os próximos disparos.

Nova agenda: evento confirmado criado após a configuração, ainda futuro e sem músico ativo pendente/confirmado ou convite vigente (convites antigos de escala recusada/removida não contam). Consulta a cada cinco minutos, inclusive à noite. Não reenvia agendas antigas como novas. Agenda criada antes da ativação pode receber apenas o lembrete.

Lembrete: evento confirmado sem escala iniciada, até 20 dias da data, de 09h às 18h em America/Bahia. Se o novo aviso já foi entregue dentro dessa janela, não envia outro. A reserva é por contato, evento e etapa. Falhas de entrega deixam reserva em análise para evitar duplicação se o provedor tiver aceitado o envio; veja logs e confirme com o provedor antes de liberar qualquer retry. Nenhuma mensagem de teste real foi enviada. Escalas parcialmente montadas e convites aguardando resposta não são classificados como sem escala; já há fluxos próprios de convite.

Validação pré-publicação: oito verificações da lógica executadas no isolador JavaScript. Após deploy, confirmar o Cron Trigger na Cloudflare e os logs da rota; não criar evento fictício em produção para testar o destinatário.
