import { calculateQuote } from './pricing.mjs';
import { ContractChangeError } from './contract-changes.mjs';

function amount(quote, key) {
  const brl = quote.items?.find((item) => item.key === key)?.amount;
  const cents = Math.round(Number(brl) * 100);
  if (!Number.isSafeInteger(cents) || cents <= 0) throw new ContractChangeError('manual_review');
  return cents;
}

export function contractChangeOfficialPricing({ supabase, workspaceId, settings, verifyCapacityAndMargin }) {
  return async function price(contract, request) {
    const receptionHours = request.reception?.hours ?? contract.reception?.hours ?? 0;
    const plan = await verifyCapacityAndMargin({ contract, request });
    if (!plan?.pricingAllowed || !plan.marginVerified) throw new ContractChangeError('manual_review');
    const [rules, pricing, areas] = await Promise.all([
      supabase.from('quote_price_rules').select('category,item_key,amount,valid_from,valid_until').eq('workspace_id', workspaceId),
      supabase.from('pricing_settings').select('*').eq('workspace_id', workspaceId).maybeSingle(),
      supabase.from('ai_service_areas').select('*').eq('workspace_id', workspaceId),
    ]);
    if ([rules, pricing, areas].some((result) => result.error)) throw new ContractChangeError('manual_review');
    const tables = {
      rules: rules.data ?? [], pricing: pricing.data, areas: areas.data ?? [],
      logisticsRules: settings?.logistics_rules || {}, minMarginPct: settings?.min_margin_pct,
    };
    const quoteAt = (hours, hasSound) => {
      const quote = calculateQuote({
        date: contract.eventDate, location: contract.location,
        formation: contract.ceremonyFormation, instruments: contract.ceremony.map(({ role }) => role),
        hasSound, reception: hours ? { hours, formation: contract.ceremonyFormation } : undefined,
      }, tables);
      if (!quote.ok || quote.approvals?.length || quote.unresolved?.length
        || quote.items?.some(({ key }) => key === 'sound_travel')) {
        throw new ContractChangeError('manual_review');
      }
      return quote;
    };
    if (receptionHours > 2 || !contract.eventDate || !contract.location) {
      throw new ContractChangeError('manual_review');
    }
    const current = quoteAt(receptionHours, request.includeSound === true);
    const receptionCents = {};
    if (request.reception) {
      receptionCents[receptionHours] = amount(current, 'reception');
      const priorHours = contract.reception?.hours;
      if (priorHours && priorHours !== receptionHours) {
        receptionCents[priorHours] = amount(quoteAt(priorHours, false), 'reception');
      }
    }
    return {
      approved: true, formation: contract.ceremonyFormation, receptionCents,
      marginVerified: plan.marginVerified, lineupVerified: plan.lineupVerified,
      sameSoundStructureVerified: plan.sameSoundStructureVerified,
      existingSoundStillCovers: plan.existingSoundStillCovers,
      soundCents: request.includeSound === true ? amount(current, 'sound') : undefined,
    };
  };
}
