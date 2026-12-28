import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import test from 'node:test'

// member_song_study liga contacts e events: a API passa a ver dois caminhos entre as duas tabelas (PGRST201).
// Quem buscar uma dentro da outra precisa dizer o caminho: contacts!fk_events_client_contact(...).
const inverso = { events: 'contacts', contacts: 'events' }
export function juncoesAmbiguas(codigo) {
  const achados = []
  for (const m of codigo.matchAll(/\.from\(\s*['"`](events|contacts)['"`]\s*\)/g)) {
    const trecho = codigo.slice(m.index + m[0].length, m.index + m[0].length + 1500).split('.from(')[0]
    if (new RegExp(`\\b${inverso[m[1]]}\\s*\\(`).test(trecho)) achados.push(codigo.slice(0, m.index).split('\n').length)
  }
  return achados
}

test('o detector encontra a junção sem caminho e aceita a que diz o caminho', () => {
  assert.deepEqual(juncoesAmbiguas("db.from('events').select('id, contacts(id)')"), [1])
  assert.deepEqual(juncoesAmbiguas("db.from('contacts').select(`id,\n events (id)`)"), [1])
  assert.deepEqual(juncoesAmbiguas("db.from('events').select('id, contacts!fk_events_client_contact(id)')"), [])
  assert.deepEqual(juncoesAmbiguas("db.from('invites').select('id, contacts(id), events(id)')"), [])
})

test('nenhuma consulta do app junta eventos e contatos sem dizer o caminho', () => {
  const arquivos = execFileSync('git', ['ls-files', 'app', 'lib', 'components'], { encoding: 'utf8' }).split('\n').filter((f) => /\.(m?js|jsx|ts|tsx)$/.test(f) && existsSync(f))
  assert.ok(arquivos.length > 200)
  assert.deepEqual(arquivos.flatMap((f) => juncoesAmbiguas(readFileSync(f, 'utf8')).map((l) => `${f}:${l}`)), [])
})
