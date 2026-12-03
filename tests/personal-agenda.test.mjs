import test from 'node:test';
import assert from 'node:assert/strict';
import { mergePersonalAgenda } from '../lib/membro/personal-agenda.mjs';

const member = { id: 'musician', workspace_id: 'tenant' };
const event = { id: 'event', workspace_id: 'tenant', status: 'confirmado' };
const row = { id: 'scale', event_id: 'event', musician_id: 'musician', status: 'confirmed', is_active: true, role: 'teclado', events: event };

test('confirmed assignment without invitation appears exactly once', () => {
  const [item, duplicate] = mergePersonalAgenda([], [row, row], member);
  assert.equal(duplicate, undefined);
  assert.equal(item.id, 'assignment:scale');
  assert.equal(item.status, 'confirmed');
  assert.equal(item.source_flags.confirmedAssignment, true);
  assert.equal(item.suggested_role_name, 'teclado');
});

test('existing real responses take precedence', () => {
  for (const status of ['confirmed', 'pending', 'declined']) {
    const invite = { id: 'invite', event_id: 'event', status };
    assert.deepEqual(mergePersonalAgenda([invite], [row], member), [invite]);
  }
});

test('filters inactive, pending, declined, foreign and cancelled rows', () => {
  const invalid = [{ is_active: false }, { status: 'pending' }, { status: 'declined' },
    { musician_id: 'other' }, { events: null }, { events: { ...event, id: 'other' } },
    { events: { ...event, workspace_id: 'other' } }, { events: { ...event, status: 'cancelado' } }];
  assert.deepEqual(mergePersonalAgenda([], invalid.map(value => ({ ...row, ...value })), member), []);
  assert.deepEqual(mergePersonalAgenda([], [row], { id: member.id }), []);
  assert.equal(mergePersonalAgenda([], [{ ...row, is_active: null }], member).length, 1);
});
