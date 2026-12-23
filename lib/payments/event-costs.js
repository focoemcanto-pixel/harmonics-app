const FIELDS = ['musician_cost', 'sound_cost', 'extra_transport_cost', 'other_cost'];

export function costFormFromEvent(event) {
  return Object.fromEntries(FIELDS.map((field) => [field, String(event?.[field] ?? '')]));
}

// Campo vazio = manter o que está salvo. Só um valor digitado (inclusive 0) altera o custo.
export function resolveEventCosts(form, event, toNumber = Number) {
  const read = (field) => {
    const typed = String(form?.[field] ?? '').trim();
    return toNumber(typed === '' ? event?.[field] ?? 0 : typed);
  };
  return {
    musicianCost: read('musician_cost'),
    soundCost: read('sound_cost'),
    extraTransportCost: read('extra_transport_cost'),
    otherCost: read('other_cost'),
  };
}
