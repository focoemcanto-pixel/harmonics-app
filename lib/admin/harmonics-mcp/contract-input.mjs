import { uuid } from './auth.mjs';

const own = Object.hasOwn;
const date = (value) => {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(value + 'T00:00:00Z');
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
};
const text = (value, limit) => typeof value === 'string' && value.length <= limit;
const cents = (value) => Number.isSafeInteger(value) && value >= 0 && value <= 100000000;
const optional = (value, check) => value === null || check(value);
const id = (value) => typeof value === 'string' && uuid.test(value);

function matches(fields, value) {
  return value && Object.getPrototypeOf(value) === Object.prototype
    && Object.entries(value).every(([key, entry]) => own(fields, key) && fields[key](entry));
}

const serviceFields = {
  id: (v) => typeof v === 'string' && /^[\w-]{1,100}$/.test(v),
  kind: (v) => text(v, 60),
  label: (v) => text(v, 120) && Boolean(v.trim()),
  formation: (v) => text(v, 120),
  roles: (v) => Array.isArray(v) && v.length <= 40 && v.every((role) => text(role, 100) && role.trim()),
  duration_minutes: (v) => optional(v, (n) => Number.isInteger(n) && n > 0 && n <= 14400),
  price_cents: cents,
  notes: (v) => text(v, 2000),
};

const changeFields = {
  event_date: date,
  event_time: (v) => optional(v, (s) => typeof s === 'string' && /^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/.test(s)),
  location_name: (v) => text(v, 256),
  location_address: (v) => text(v, 500),
  has_sound: (v) => typeof v === 'boolean',
  has_transport: (v) => typeof v === 'boolean',
  total_cents: cents,
  payment_method: (v) => text(v, 120) && Boolean(v.trim()),
  signal_due_date: (v) => optional(v, date),
  balance_due_date: (v) => optional(v, date),
  card_due_date: (v) => optional(v, date),
  payment_card: (v) => typeof v === 'boolean',
  service_specs: (v) => Array.isArray(v) && v.length <= 30
    && v.every((s) => matches(serviceFields, s) && s.id && s.kind && s.label),
};
const pricedFields = ['event_date', 'location_name', 'location_address', 'has_sound', 'has_transport', 'service_specs'];

export const operations = Object.freeze({
  consultar_conexao: {
    scope: 'status:read',
    valid: (args) => !Object.keys(args).length,
  },
  consultar_disparos: {
    scope: 'dispatch:read',
    valid: (args) => matches({
      event_id: id, invite_id: id, status: (v) => ['sent', 'failed', 'pending', 'skipped'].includes(v),
    }, args),
  },
  pesquisar_contratos: {
    scope: 'contracts:read',
    valid: (args) => Object.keys(args).length > 0 && matches({
      client_name: (v) => text(v, 160) && /[\p{L}\p{N}]{2}/u.test(v),
      event_date: date,
      event_id: id,
    }, args),
  },
  consultar_contrato: {
    scope: 'contracts:read',
    valid: (args) => matches({ contract_id: id }, args) && own(args, 'contract_id'),
  },
  preparar_revisao_contratual: {
    scope: 'contracts:prepare',
    valid: (args) => matches({ contract_id: id, changes: (v) => matches(changeFields, v) }, args)
      && own(args, 'contract_id') && own(args, 'changes') && Object.keys(args.changes).length > 0
      && (own(args.changes, 'total_cents') || !pricedFields.some((key) => own(args.changes, key))),
  },
  consultar_status_revisao: {
    scope: 'contracts:read',
    valid: (args) => matches({ contract_id: id, revision_id: id }, args)
      && own(args, 'contract_id') && own(args, 'revision_id'),
  },
});

export function nativeChanges(changes) {
  const { total_cents: total, service_specs: specs, ...fields } = changes;
  if (total !== undefined) fields.agreed_amount = total / 100;
  if (specs !== undefined) {
    fields.service_specs = specs.map(({ price_cents: price, ...service }) =>
      price === undefined ? service : { ...service, price_amount: price / 100 });
  }
  return fields;
}
