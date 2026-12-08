import { calculateQuote } from './pricing.mjs';

const quoteFormations = ['Duo', 'Trio', 'Quarteto', 'Quinteto', 'Sexteto'];
const cancelled = new Set(['cancelado', 'cancelada', 'cancelled', 'canceled']);
const normalCity = value => String(value || '').normalize('NFD').replace(/\p{Diacritic}/gu, '')
  .toLowerCase().replace(/\s*[,/-]\s*ba$/, '').trim();

export function testCommercialContext(request, { areas, rules, pricing, settings, events }) {
  const agenda = events.some(event => !cancelled.has(String(event.status).toLowerCase()))
    ? 'requires_review' : 'no_event_recorded';
  const city = normalCity(request.city);
  const matches = areas.filter(area => area.active !== false
    && [area.name, ...(area.match_terms || [])].some(term => normalCity(term) === city));
  if (matches.length !== 1 || matches[0].status !== 'served') {
    return { agenda, quote_status: 'requires_review', offers: [] };
  }
  const area = matches[0];
  const offers = (request.formation ? [request.formation] : quoteFormations).flatMap(formation => {
    const quote = calculateQuote({
      date: request.event_date, location: area.name, formation,
      instruments: request.instruments, hasSound: request.has_sound,
      reception: { formation: request.reception_formation, hours: request.reception_hours },
    }, {
      areas: [area], rules, pricing,
      logisticsRules: settings?.logistics_rules, minMarginPct: settings?.min_margin_pct,
    });
    if (!quote.final) return [];
    const cents = key => Math.round((quote.items.find(item => item.key === key)?.amount || 0) * 100);
    const base = cents('ceremony');
    const reception = cents('reception');
    const sound = cents('sound');
    const total = Math.round(quote.total * 100);
    return [{
      formation, base_amount_cents: base, reception_amount_cents: reception, sound_amount_cents: sound,
      transport_amount_cents: total - base - reception - sound, total_cents: total,
    }];
  });
  return { agenda, quote_status: offers.length ? 'official' : 'requires_review', offers };
}
