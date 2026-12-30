import { getServiceSpecs } from './service-specs.mjs';

// Server-only projection into the existing native revision pipeline.
// Preserve all other service specs and the existing signed source.
export function naraNativeRevisionChanges(precontract, proposal) {
  const changes = { agreed_amount: proposal.updatedTotalCents / 100 };
  if (proposal.includeSound) changes.has_sound = true;
  if (!proposal.reception) return changes;
  const services = getServiceSpecs(precontract);
  const receptions = services.filter(({ kind }) => kind === 'reception');
  if (receptions.length > 1) throw new Error('ambiguous_reception');
  const previous = receptions[0];
  const { hours, lineup } = proposal.reception;
  const formation = ['Solo', 'Duo', 'Trio', 'Quarteto', 'Quinteto', 'Sexteto', 'Septeto'][lineup.length - 1];
  if (!formation) throw new Error('unsupported_formation');
  const reception = {
    ...previous,
    id: previous?.id || 'reception',
    kind: 'reception',
    label: previous?.label || 'Receptivo',
    formation,
    roles: lineup.map(({ role }) => role),
    duration_minutes: hours * 60,
  };
  if (!previous && services.some(({ id }) => id === reception.id)) throw new Error('ambiguous_reception');
  changes.service_specs = previous ? services.map((item) => item === previous ? reception : item) : [...services, reception];
  return changes;
}
