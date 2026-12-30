const extras = Object.freeze({
  1: { substitute: 25000, include: 35000 },
  2: { substitute: 30000, include: 50000 },
});

export class ContractChangeError extends Error {
  constructor(code) {
    super(code);
    this.code = code;
  }
}

function requireThat(condition, code) {
  if (!condition) throw new ContractChangeError(code);
}

function money(amount) {
  requireThat(Number.isSafeInteger(amount) && amount >= 0, 'invalid_amount');
  return amount;
}

function roleText(value) {
  requireThat(typeof value === 'string' && value.trim().length > 0
    && value.trim().length <= 100, 'invalid_musician_role');
  return value.trim();
}

function musicianKey(value) {
  return roleText(value).normalize('NFC').toLocaleLowerCase('pt-BR');
}

function personalize(ceremony, substitutions, inclusions, hours) {
  const rates = extras[hours];
  requireThat(rates && Array.isArray(ceremony) && ceremony.length > 0
    && Array.isArray(substitutions) && Array.isArray(inclusions), 'manual_review');
  const replaced = new Set();
  const source = new Set(ceremony.map(({ slot }) => slot));
  requireThat(source.size === ceremony.length && source.size <= 20, 'invalid_formation');
  const bySlot = new Map();
  const identities = new Set(ceremony.map(({ musician }) => musicianKey(musician)));
  requireThat(identities.size === ceremony.length, 'manual_review');

  for (const substitution of substitutions) {
    const { slot, musician, role } = substitution;
    const key = musicianKey(musician);
    requireThat(source.has(slot) && !replaced.has(slot) && !identities.has(key), 'duplicate_or_ambiguous_musician');
    replaced.add(slot);
    identities.add(key);
    bySlot.set(slot, { musician: musician.trim(), role: roleText(role) });
  }
  const lineup = ceremony.map(({ slot, musician, role }) => (
    bySlot.get(slot) || { musician: roleText(musician), role: roleText(role) }
  ));
  for (const addition of inclusions) {
    const key = musicianKey(addition.musician);
    requireThat(!identities.has(key), 'duplicate_or_ambiguous_musician');
    identities.add(key);
    lineup.push({ musician: addition.musician.trim(), role: roleText(addition.role) });
  }
  requireThat(lineup.length <= 20, 'invalid_formation');
  return {
    lineup,
    substitutionCents: substitutions.length * rates.substitute,
    inclusionCents: inclusions.length * rates.include,
  };
}

// Pricing evidence comes from the authorized commercial engine, never tool/model input.
// Reference prices for an existing reception are used only to price the difference.
export function prepareContractChange(contract, request, pricing) {
  requireThat(contract?.verifiedClient === true && contract?.signed === true
    && contract?.id && contract?.version && contract?.updatedAt
    && contract?.eventId && contract?.recipientRef && contract?.paymentVersion, 'contract_link_unverified');
  requireThat(typeof request?.reason === 'string' && request.reason.trim().length > 0
    && request.reason.trim().length <= 1200, 'invalid_reason');
  requireThat(pricing?.approved === true && pricing.marginVerified === true, 'manual_review');
  requireThat(request.reception || request.includeSound === true, 'empty_change');
  const previousTotalCents = money(contract.totalCents);
  const confirmedPaidCents = money(contract.confirmedPaidCents);
  const disclosed = [];
  let reception = null;
  if (request.reception) {
    const { hours, substitutions, inclusions } = request.reception;
    const before = contract.reception;
    requireThat([1, 2].includes(hours) && (!before || ([1, 2].includes(before.hours) && hours >= before.hours)), 'manual_review');
    requireThat(pricing.formation === contract.ceremonyFormation, 'manual_review');
    const selected = personalize(contract.ceremony, substitutions, inclusions, hours);
    const baseCents = money(pricing.receptionCents?.[hours]);
    requireThat(baseCents > 0, 'manual_review');
    let baseDelta = baseCents;
    let substitutionDelta = selected.substitutionCents;
    let inclusionDelta = selected.inclusionCents;
    if (before) {
      requireThat(before.breakdownVerified === true, 'manual_review');
      const previous = personalize(contract.ceremony, before.substitutions, before.inclusions, before.hours);
      const previousBaseCents = money(pricing.receptionCents?.[before.hours]);
      requireThat(previousBaseCents > 0, 'manual_review');
      baseDelta -= previousBaseCents;
      substitutionDelta -= previous.substitutionCents;
      inclusionDelta -= previous.inclusionCents;
    }
    requireThat(baseDelta >= 0 && substitutionDelta >= 0 && inclusionDelta >= 0, 'manual_review');
    requireThat(pricing.lineupVerified === true, 'availability_unverified');
    reception = { hours, lineup: selected.lineup, substitutions, inclusions };
    disclosed.push(
      { label: 'Receptivo e duração', cents: baseDelta },
      { label: 'Substituições', cents: substitutionDelta },
      { label: 'Inclusões', cents: inclusionDelta },
    );
  }
  if (request.includeSound === true) {
    requireThat(contract.hasSound === false && pricing.sameSoundStructureVerified === true, 'manual_review');
    const soundCents = money(pricing.soundCents);
    requireThat(soundCents > 0, 'manual_review');
    disclosed.push({ label: 'Sonorização', cents: soundCents });
  } else if (contract.hasSound && request.reception) {
    requireThat(pricing.existingSoundStillCovers === true, 'manual_review');
  }
  const differenceCents = money(disclosed.reduce((sum, item) => sum + item.cents, 0));
  requireThat(differenceCents > 0, 'manual_review');
  return {
    contractId: contract.id, contractVersion: contract.version, contractUpdatedAt: contract.updatedAt,
    eventId: contract.eventId, recipientRef: contract.recipientRef, paymentVersion: contract.paymentVersion,
    previousReceptionHours: contract.reception?.hours ?? null, previousHasSound: contract.hasSound,
    reason: request.reason.trim(), reception, includeSound: request.includeSound === true,
    previousTotalCents, confirmedPaidCents, differenceCents, updatedTotalCents: money(previousTotalCents + differenceCents),
    items: disclosed.filter(({ cents }) => cents > 0),
  };
}

export function customerChangeQuote(proposal) {
  return {
    items: proposal.items,
    differenceCents: proposal.differenceCents,
    updatedTotalCents: proposal.updatedTotalCents,
  };
}
