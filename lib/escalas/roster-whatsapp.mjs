import { rosterName } from './member-roster.mjs';
// Mensagem pronta para falar com quem está na escala. Usada pela janela do portal atual e pela do Portal 2.0.
export function buildWhatsAppMessage(item, eventTitle, origin = typeof window !== 'undefined' ? window.location.origin : '') {
  const name = rosterName(item).split(/\s+/)[0] || 'tudo bem';
  const role = String(item?.role || item?.suggested_role_name || item?.contact_tag_text || '').trim();
  const status = String(item?.status || 'pending').toLowerCase();
  const platformUrl = origin ? `${origin}/membro` : '';
  const eventLine = `Evento: ${eventTitle || 'evento da Harmonics'}${role ? `\nFunção: ${role}` : ''}`;
  if (status === 'confirmed') return `Oi, ${name}! Passando para lembrar da sua escala na Harmonics. 🎶\n\n${eventLine}\n\nSua presença está confirmada. Você pode conferir os detalhes, repertório e informações do evento aqui:\n${platformUrl}`;
  if (status === 'pending') return `Oi, ${name}! Sua escala na Harmonics ainda está pendente de resposta. 🎶\n\n${eventLine}\n\nPor favor, acesse a plataforma para confirmar. Se não puder participar, recuse por lá para conseguirmos ajustar a equipe:\n${platformUrl}`;
  return `Oi, ${name}! Estou entrando em contato sobre esta escala da Harmonics. 🎶\n\n${eventLine}\n\nConfira os detalhes na plataforma:\n${platformUrl}`;
}
