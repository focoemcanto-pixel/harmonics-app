import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { closeTestTurn, readTestDraft } from './test-turn-lifecycle.mjs';

test('expired turns are terminal and preserved; missing, unauthorized and failed reads remain distinct', async () => {
  const database = new DatabaseSync(':memory:');
  database.exec(`
    CREATE TABLE nara_test_cases(message_ref TEXT, conversation_ref TEXT, status TEXT, draft TEXT, expires_at INTEGER);
    CREATE TABLE nara_test_authorization(conversation_ref TEXT, expires_at INTEGER);
    INSERT INTO nara_test_authorization VALUES ('allowed', unixepoch()+600), ('revoked', unixepoch()-1);
    INSERT INTO nara_test_cases VALUES
      ('expired','allowed','drafted','archived text',unixepoch()-1),
      ('active','allowed','drafted','fresh text',unixepoch()+600),
      ('revoked','revoked','drafted','private text',unixepoch()+600),
      ('closed','allowed','closed','private text',unixepoch()+600);
  `);
  const d1 = { prepare(sql) { return { bind(...values) { return {
    first: async () => database.prepare(sql).get(...values),
    run: async () => ({ meta: database.prepare(sql).run(...values) }),
  }; } }; } };
  assert.deepEqual(await readTestDraft(d1, 'expired'), {
    code: 200, body: { status: 'closed', reason: 'expired', draft: null, envios: false },
  });
  assert.deepEqual(await readTestDraft(d1, 'unknown'), { code: 404, body: { error: 'not_found' } });
  assert.deepEqual(await readTestDraft(d1, 'revoked'), { code: 403, body: { error: 'test_not_authorized' } });
  assert.equal((await readTestDraft(d1, 'closed')).body.draft, null);
  assert.equal((await readTestDraft(d1, 'active')).body.draft, 'fresh text');
  assert.equal(await closeTestTurn(d1, 'expired', 'allowed', 'cancel'), false);
  assert.equal(await closeTestTurn(d1, 'expired', 'allowed', 'receipt'), false);
  assert.equal(database.prepare("SELECT draft FROM nara_test_cases WHERE message_ref='expired'").get().draft, 'archived text');
  assert.equal(await closeTestTurn(d1, 'active', 'allowed', 'receipt'), true);
  await assert.rejects(readTestDraft({ prepare() { throw new Error('unavailable'); } }, 'active'), /unavailable/);
});
