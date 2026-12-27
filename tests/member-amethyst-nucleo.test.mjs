import test from 'node:test';
import assert from 'node:assert/strict';
import { createRealCore, paraEvento, agoraLocal, norm } from '../lib/membro/amethyst-nucleo.mjs';

const ev = (n, date, time, o = {}) => ({
  id: 'c' + n, eventId: 'e' + n, clientName: o.name || 'Cliente ' + n, eventDate: date, eventTime: time, locationName: o.local || 'Espaço Tropicália',
  formation: 'Duo', instruments: 'Voz, Violão', inviteStatus: o.st || 'confirmed', isPersonalInvite: !o.global, isGlobalAgenda: !!o.global,
  suggestedRoleName: 'Vocal masculino', hasAntesala: !!o.ante, antesalaDurationMinutes: o.ante || 0, eventStatus: o.status || 'active', isDone: !!o.done,
  repertorioItems: o.musicas || [], repertoireConfig: o.cfg || null, serviceSpecs: [],
});
const MUS = [{ id: 'r1', musica: 'Canon in D', momento: 'Cortejo', musicalKey: 'D', quemEntra: 'Noiva', observacao: 'Entrar no 2º refrão' }, { id: 'r2', musica: 'Ave Maria', momento: 'Cerimônia', musicalKey: 'F' }];
const NOW = '2026-12-25T13:00:00-03:00';
const base = (member, extra = {}) => ({
  member, now: NOW,
  agendaItems: [ev(1, '2026-12-25', '16:00', { musicas: MUS, cfg: { status: 'FINALIZADO' } }), ev(2, '2026-12-28', '16:30'), ev(3, '2026-12-25', '10:00'), ev(4, '2026-12-27', '19:00', { status: 'cancelled' })],
  pendentes: [ev(8, '2027-01-16', '16:00', { st: 'pending', name: 'Sofia & André' })], recusados: [], repertorios: [], scaleRows: [], ...extra,
});
const musico = { id: 'm1', name: 'Ana Souza', workspace_id: 'w1', isAdmin: false };
const mem = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), m }; };

test('fuso do portal: agora é America/Bahia', () => {
  const d = agoraLocal(new Date('2026-12-26T02:30:00Z'));
  assert.equal(d.getDate(), 25); assert.equal(d.getHours(), 23);
});

test('regra atual de produção: passou da hora de início = concluído (proposta T não aplicada)', () => {
  const C = createRealCore(base(musico), {}, null);
  assert.equal(C.tempo(C.ev('e3')).fase, 'concluido');
  assert.equal(C.tempo(C.ev('e1')).fase, 'hoje');
  assert.equal(C.tempo(C.ev('e2')).fase, 'futuro');
  assert.equal(C.chegada(C.ev('e2')), '14:30');
});

test('cancelado não aparece na agenda nem nos próximos', () => {
  const C = createRealCore(base(musico), {}, null);
  assert.ok(!C.agenda().some((e) => e.id === 'e4'));
  assert.deepEqual(C.proximos().map((e) => e.id), ['e1', 'e2']);
});

test('músico nunca recebe alertas operacionais; gestor recebe pela política real', () => {
  const C = createRealCore(base(musico), {}, null);
  assert.equal(C.veAlertas(), false); assert.deepEqual(C.alertas(), []); assert.equal(C.coberturaRotulo(C.ev('e1')), '');
  const g = createRealCore(base({ ...musico, isAdmin: true }, { agendaItems: [ev(5, '2026-12-30', '18:00', { global: true })] }), {}, null);
  assert.equal(g.veAlertas(), true);
  const a = g.alertas(); assert.equal(a.length, 4); assert.ok(a.every((x) => Array.isArray(x.lista)));
});

test('convite pendente: resposta otimista e chamada à ação real', () => {
  const chamadas = []; const C = createRealCore(base(musico), { responder: (item, acao) => chamadas.push([item.eventId, acao]) }, null);
  assert.deepEqual(C.convitesPendentes().map((e) => e.id), ['e8']); assert.equal(C.part(C.ev('e8')), 'convite');
  C.responder('e8', 'accept');
  assert.deepEqual(chamadas, [['e8', 'accept']]); assert.equal(C.convitesPendentes().length, 0);
  assert.equal(C.part(C.ev('e8')), 'minha'); assert.ok(C.agenda().some((e) => e.id === 'e8'));
});

test('repertório real: seções na ordem, tom, quem entra e observação da noiva', () => {
  const C = createRealCore(base(musico), {}, null); const e = C.ev('e1');
  assert.equal(e.repStatus, 'disponivel'); assert.deepEqual(e.repertorio.map((s) => s.nome), ['Cortejo', 'Cerimônia']);
  const [m1] = C.ordemLive(e); assert.equal(C.mus(m1).titulo, 'Canon in D'); assert.equal(C.tom(e.id, m1), 'D'); assert.equal(C.comNoiva(e).length, 1);
  assert.equal(C.ev('e2').repStatus, 'nao_enviado'); assert.deepEqual(C.paraEstudar().map((x) => x.id), ['e1']);
});

test('estado da interface separado por conta e workspace; sair limpa', () => {
  const st = mem(); const C = createRealCore(base(musico), {}, st);
  C.marcarEstudada('e1', C.ordemLive(C.ev('e1'))[0]); C.set({ t7: { amethyst: 'repertorios' } });
  assert.equal(C.progresso(C.ev('e1')).feitas, 1);
  return new Promise((ok) => setTimeout(() => {
    assert.ok(st.m.has('harmonics:amethyst:v1:m1:w1'));
    const outro = createRealCore(base({ ...musico, id: 'm2' }), {}, st); assert.equal(outro.progresso(outro.ev('e1')).feitas, 0);
    const mesma = createRealCore(base(musico), {}, st); assert.equal(mesma.progresso(mesma.ev('e1')).feitas, 1);
    mesma.sair(); assert.equal(st.m.has('harmonics:amethyst:v1:m1:w1'), false); assert.equal(mesma.progresso(mesma.ev('e1')).feitas, 0); ok();
  }, 150));
});

test('núcleo recriado com novos dados mantém o estado da interface', () => {
  const C = createRealCore(base(musico), {}, null); C.set({ t7: { amethyst: 'escalas' } });
  const D2 = createRealCore(base(musico), {}, null, C.S()); assert.deepEqual(D2.S().t7, { amethyst: 'escalas' });
});

test('busca por nome, local e data (dd/mm) usa a busca real', () => {
  const C = createRealCore(base(musico), {}, null);
  assert.deepEqual(C.busca('sofia').map((e) => e.id), ['e8']);
  assert.ok(C.busca('25/12').some((e) => e.id === 'e1'));
});

test('sem dado fictício: traje, tom pessoal e painel de demonstração desligados', () => {
  const C = createRealCore(base(musico), {}, null);
  assert.equal(C.traje(C.ev('e1')), null); assert.equal(C.podeTrajes(), false); assert.deepEqual(C.convitesExpirados(), []);
  assert.equal(C.D.membro.iniciais, 'AS'); assert.equal(C.saudacao(), 'Boa tarde');
});

test('iniciais só com letras (entram no desenho sem escape)', () => {
  const C = createRealCore(base({ ...musico, name: '<img src=x> "Zé"' }), {}, null);
  assert.match(C.D.membro.iniciais, /^\p{L}{0,2}$|^M$/u); assert.ok(!/[<>"]/.test(C.D.membro.iniciais));
});

test('paraEvento: antessala, convite e agenda global', () => {
  const e = paraEvento(ev(9, '2027-01-02', '17:00', { ante: 30, global: true }));
  assert.equal(e.antessala, '30 min'); assert.equal(e.origem, 'global');
  assert.equal(paraEvento(ev(10, '2027-01-02', '17:00', { st: 'pending' })).origem, 'convite');
});

test('escala do evento vem das linhas reais (ativas) do evento', () => {
  const rows = [{ event_id: 'e1', member_name: 'Ana Souza', role_name: 'Voz', member_phone: '71 99999-0000', status: 'confirmed' }, { event_id: 'e1', member_name: 'Bruno', role_name: 'Violão', status: 'pending', is_active: false }, { event_id: 'e2', member_name: 'Caio', role_name: 'Piano' }];
  const C = createRealCore(base(musico, { scaleRows: rows }), {}, null);
  assert.deepEqual(C.ev('e1').escala, [{ nome: 'Ana Souza', funcao: 'Voz', tel: '71 99999-0000', st: 'confirmado', mid: '', foto: '' }]);
  assert.equal(C.ev('e2').escala.length, 1);
});

test('escala no formato real do painel: função, nome e telefone de cada músico', () => {
  const linhas = [
    { id: 1, event_id: 'e1', musician_id: 'm1', role: 'Vocal Masculino', status: 'confirmed', name: 'Rafa Lima', musician_name: 'Rafa Lima', musician_phone: '11900000007', contact_tag_text: 'Cantor', is_active: true },
    { id: 2, event_id: 'e1', musician_id: 'm2', role: '', status: 'pending', name: 'Duda Reis', musician_phone: '', contact_tag_text: 'Tecladista', is_active: true },
  ];
  const ev = paraEvento({ id: 'c1', eventId: 'e1', clientName: 'Ana & Leo', eventDate: '2027-01-10', eventTime: '16:00', inviteStatus: 'confirmed' }, { scaleRows: linhas, member: null, repIds: new Set() });
  assert.deepEqual(ev.escala, [
    { nome: 'Rafa Lima', funcao: 'Vocal Masculino', tel: '11900000007', st: 'confirmado', mid: 'm1', foto: '' },
    { nome: 'Duda Reis', funcao: 'Tecladista', tel: '', st: 'pendente', mid: 'm2', foto: '' },
  ]);
});

test('ícone por função: vocabulário real do cadastro não cai na bateria', async () => {
  const fs = await import('node:fs'); const casca = fs.readFileSync(new URL('../public/membro/cortejo/casca.js', import.meta.url), 'utf8');
  const corpo = casca.match(/const instr = \(f\) => \{ const n = C\.norm\(f\); return ([^;]+); \};/)[1];
  const instr = new Function('C', 'f', `const n = C.norm(f); return ${corpo};`).bind(null, { norm });
  const casos = { 'Vocal Masculino': 'voz', 'Vocal Feminino': 'voz', Voz: 'voz', 'Voz e violão': 'voz', Cantora: 'voz', Teclado: 'piano', Tecladista: 'piano', Piano: 'piano', Violino: 'cordas', Cello: 'cordas', 'Violão': 'cordas', Flauta: 'sopro', 'Sax tenor': 'sopro', 'Percussão': 'bateria', Bateria: 'bateria', 'Técnico de som': 'nota', '': 'nota' };
  for (const [f, esperado] of Object.entries(casos)) assert.equal(instr(f), esperado, f);
});

test('escala: recusado e reserva não viram "pendente"; editar segue a permissão de montar escala, como no portal atual', async () => {
  const { linhasEscala } = await import('../lib/membro/amethyst-nucleo.mjs');
  assert.deepEqual(linhasEscala([{ name: 'A', status: 'declined' }, { name: 'B', status: 'backup' }, { name: 'C', status: 'confirmed' }, { name: 'D' }, { name: 'E', is_active: false }]).map((x) => x.st), ['recusado', 'reserva', 'confirmado', 'pendente']);
  const ve = (m) => createRealCore(base(m), {}, null).montaEscala();
  assert.equal(ve({ id: 'm1', name: 'X' }), false); assert.equal(ve({ id: 'm1', name: 'X', canManageSchedules: true }), true); assert.equal(ve({ id: 'm1', name: 'X', isAdmin: true }), true);
});

test('escala: a janela busca a equipe ao abrir e a cena mede o corredor quando a Home aparece', async () => {
  const fs = await import('node:fs'); const ler = (p) => fs.readFileSync(new URL('../' + p, import.meta.url), 'utf8');
  const abas = ler('public/membro/cortejo/amethyst-abas.js'); assert.ok(abas.includes('window.__AM_ACOES.equipe(id).then') && abas.includes('Buscando a equipe…'));
  assert.ok(ler('app/membro/MemberDashboard.js').includes("fetch('/api/membro/escala/by-client?fotos=1&eventId='"));
  const cena = ler('public/membro/cortejo/amethyst.js'); assert.ok(cena.includes('c.ro = new ResizeObserver(mede)') && cena.includes('if (!W || !H) return;'));
});

test('escala: a mensagem do WhatsApp é a mesma do portal atual', async () => {
  const { buildWhatsAppMessage } = await import('../lib/escalas/roster-whatsapp.mjs');
  const m = buildWhatsAppMessage({ name: 'Ana Souza', role: 'Voz', status: 'confirmed' }, 'Marina & Caio', 'https://x.test');
  assert.ok(m.startsWith('Oi, Ana!') && m.includes('Função: Voz') && m.includes('está confirmada') && m.endsWith('https://x.test/membro'));
});

test('escala: foto do colega só de URL https assinada (ou da homologação); qualquer outra é descartada', async () => {
  const { linhasEscala } = await import('../lib/membro/amethyst-nucleo.mjs');
  const l = linhasEscala([{ name: 'A', photo_url: 'https://x.supabase.co/storage/v1/object/sign/contact-avatars/w/a.jpg?token=t' }, { name: 'B', photo_url: 'javascript:alert(1)' }, { name: 'C', photo_url: 'http://x/a.jpg' }]);
  assert.deepEqual(l.map((x) => x.foto.slice(0, 8)), ['https://', '', '']);
});
