// Núcleo REAL do Cortejo Amethyst: a mesma interface do `nucleo.js` do artefato aprovado (HXN.create), calculada sobre os
// dados reais do painel (já filtrados pelo servidor/RLS) e as REGRAS ATUAIS de produção. Nada de dado fictício.
// Diferenças deliberadas em relação ao protótipo (ver PORTE-LITERAL.md):
//  - tempo(): duração efetiva (event-time.mjs), autorizada pelo dono em 27/12: o início não encerra o evento.
//  - traje(): vem do cadastro do Admin (event_outfits); sem traje definido → null. O portal só lê; quem edita é o Admin. tom "só para mim": fora (tom é o do repertório).
//  - estudadas: marca pessoal por música e evento; o aparelho responde na hora e sincroniza com o servidor (song-study.mjs).
import { sortRepertoireItems, normalizeSection } from '../repertorio/order.mjs';
import { authorizedEvents, buildHome, searchEvents, localDay } from './home-model.mjs';
import { canSeeScaleCoverage, scaleCoverage } from '../escalas/coverage-policy.mjs';
import { studyKey, markStudy, isStudied } from './song-study.mjs';
import { isReady } from '../automation/repertoire-ready-policy.mjs';
import { faseNoTempo } from './event-time.mjs';
const ROTULO_BLOCO = { antessala: 'Antessala', cortejo: 'Cortejo', cerimonia: 'Cerimônia', saida: 'Saída', receptivo: 'Receptivo', custom_event: 'Repertório do evento' };

const TZ = 'America/Bahia';
export const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
export const DIAS = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];
export const norm = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
const p2 = (n) => String(n).padStart(2, '0');
const hhmm = (t) => (/^\d{1,2}:\d{2}/.test(String(t || '')) ? String(t).slice(0, 5).padStart(5, '0') : '');
const CANCEL = ['cancelled', 'canceled', 'cancelado', 'deleted', 'arquivado', 'archived'];

// "agora" no fuso do portal (America/Bahia), como Date local com os mesmos campos (o artefato usa getHours/getDate)
export function agoraLocal(now = new Date()) {
  const f = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).formatToParts(now);
  const g = (t) => +f.find((p) => p.type === t).value;
  return new Date(g('year'), g('month') - 1, g('day'), g('hour'), g('minute'), g('second'));
}

const minutos = (txt) => { if (!txt) return 0; const h = /(\d+(?:[.,]\d+)?)\s*h/.exec(txt); const m = /(\d+)\s*min/.exec(txt); return (h ? parseFloat(h[1].replace(',', '.')) * 60 : 0) + (m ? +m[1] : 0); };
const durLabel = (min) => { const n = Number(min) || 0; if (!n) return ''; const h = Math.floor(n / 60), m = n % 60; return h ? h + ' h' + (m ? ' ' + m + ' min' : '') : m + ' min'; };

// item real do painel → evento no formato do artefato (dados.js)
// linhas da escala no formato real do painel (lib/escalas/member-roster.mjs: name, role, musician_phone) e no do laboratório
const SIT = { confirmed: 'confirmado', declined: 'recusado', backup: 'reserva' };
export const linhasEscala = (rows) => (rows || []).filter((r) => r.is_active !== false).map((r) => ({ nome: r.name || r.musician_name || r.member_name || r.snapshot_name || 'Músico', funcao: r.role || r.role_name || r.contact_tag_text || r.instrument || '', tel: r.musician_phone || r.member_phone || r.phone || '', st: SIT[String(r.status || '').toLowerCase()] || 'pendente', mid: String(r.musician_id || r.contact_id || ''), foto: /^https:\/\//.test(String(r.photo_url || '')) || /^\/membro\/homologacao\//.test(String(r.photo_url || '')) ? String(r.photo_url) : '' }));
export function paraEvento(item, { scaleRows = [], member = null, repIds = new Set(), tons = null } = {}) {
  const id = String(item.eventId || '');
  const st = String(item.inviteStatus || '').toLowerCase();
  const status = st === 'confirmed' ? 'confirmado' : st === 'declined' ? 'recusado' : st === 'pending' ? 'pendente' : 'confirmado';
  const global = item.isGlobalAgenda === true && item.isPersonalInvite !== true;
  const origem = global ? 'global' : status === 'pendente' ? 'convite' : 'escala';
  const cfg = item.repertoireConfig || null;
  // ordem canônica da montagem do cliente (mesma do Live, da playlist e do PDF)
  const itens = sortRepertoireItems(Array.isArray(item.repertorioItems) ? item.repertorioItems : [], { sectionOf: (m) => m.section || m.momento, orderOf: (m) => m.item_order ?? m.ordem });
  // músicas e seções do repertório real (ordem do repertório)
  const musicas = {}; const secoes = [];
  itens.forEach((m, i) => {
    const mid = id + ':' + (m.id || m.repertoire_item_id || i); // = itemId da playlist real
    musicas[mid] = { titulo: m.musica || m.label || '(sem título)', artista: m.artists || '', tom: (tons && tons[String(m.id || m.repertoire_item_id || '')]) || m.musicalKey || '—', quemEntra: m.quemEntra || '', obsNoiva: m.observacao || '', momento: m.momento || '', chave: studyKey({ titulo: m.musica || m.label, artista: m.artists, momento: m.momento || m.section }), yt: m.referencia || '', letra: [] };
    const sec = normalizeSection(m.section || m.momento); const nome = ROTULO_BLOCO[sec] || m.momento || m.section || 'Repertório';
    const s = secoes.at(-1); if (s && s.sec === sec) s.ids.push(mid); else secoes.push({ nome, sec, ids: [mid], generos: m.genres || '', artistas: m.artists && !m.musica ? m.artists : '' });
  });
  const disp = repIds.has(id) || (cfg ? isReady(cfg) : false);
  const cobertura = (() => { if (!member || !canSeeScaleCoverage(member)) return ''; const c = scaleCoverage(item, scaleRows, member); return c?.state === 'empty' ? 'vazia' : c?.state === 'partial' ? 'parcial' : c ? 'completa' : ''; })();
  const escala = linhasEscala(scaleRows.filter((r) => String(r.event_id) === id));
  const revisao = ['AGUARDANDO_REVISAO', 'REVISAO_SOLICITADA', 'REVIEW_REQUESTED'].includes(String(cfg?.status || '').toUpperCase());
  return {
    id, item, cliente: item.clientName || 'Evento', data: item.eventDate || '', hora: hhmm(item.eventTime) || '23:59', local: item.locationName || '', cidade: '',
    formacao: item.formation || '', instrumentos: item.instruments || '', minhaFuncao: item.suggestedRoleName || '', origem, status,
    enviado: item.sentAt ? String(item.sentAt).slice(0, 10) : '',
    servicos: (Array.isArray(item.serviceSpecs) ? item.serviceSpecs : []).map((s) => ({ nome: s.label || s.name || s.service_name || '', tipo: String(s.kind || ''), formacao: s.formation || '', funcoes: s.roles || s.functions || '', duracao: s.duration_label || durLabel(s.duration_minutes), min: Number(s.duration_minutes) > 0 ? Number(s.duration_minutes) : 0, notas: s.notes || '' })),
    receptivo: item.hasReception ? (item.receptionDurationLabel || (item.receptionHours ? item.receptionHours + ' h' : 'incluído')) : '',
    antessala: item.hasAntesala ? (item.antesalaDurationMinutes ? item.antesalaDurationMinutes + ' min' : 'incluída') : '',
    som: !!item.hasSound, cobertura, revisao, escala,
    notaBanda: item.bandNotes || '', notaPor: item.bandNotesUpdatedBy || '', notaEm: item.bandNotesUpdatedAt || '',
    config: { gerais: cfg?.general_notes || cfg?.notes || '', antessala: cfg?.ante_room_notes || '', saida: cfg?.exit_notes || '' },
    repertorio: disp ? secoes : [], repStatus: disp && secoes.length ? 'disponivel' : 'nao_enviado', pdf: !!item.repertorioPdfUrl,
    cancelado: CANCEL.includes(norm(item.eventStatus)), concluidoStatus: !!item.isDone, musicas,
  };
}

/**
 * Cria o núcleo real. `dados` = { member, agendaItems, pendentes, recusados, repertorios, scaleRows, now? };
 * `acoes` = callbacks reais { responder(item, 'accept'|'decline') }. `armazenamento` = localStorage (ou null em teste).
 */
export function createRealCore(dados, acoes = {}, armazenamento = (typeof localStorage !== 'undefined' ? localStorage : null), estadoUi = null) {
  const member = dados.member || {};
  const agoraFn = () => agoraLocal(dados.now ? new Date(dados.now) : new Date());
  const repIds = new Set((dados.repertorios || []).map((r) => String(r.eventId || '')));
  // tons: tom salvo agora pela central de estudo (mesma rota do repertório), até a próxima leitura do servidor
  const ctx = { scaleRows: dados.scaleRows || [], member, repIds, tons: dados.tons || null };
  const base = authorizedEvents(dados.agendaItems || []);
  const EV_AG = base.map((i) => paraEvento(i, ctx));
  const EV_PEND = (dados.pendentes || []).map((i) => paraEvento(Object.assign({}, i, { inviteStatus: 'pending' }), ctx));
  const EV_REC = (dados.recusados || []).map((i) => paraEvento(Object.assign({}, i, { inviteStatus: 'declined' }), ctx));
  const porId = new Map(); [...EV_REC, ...EV_PEND, ...EV_AG].forEach((e) => porId.set(e.id, e));
  const EVENTOS = [...porId.values()];
  const MUS = {}; EVENTOS.forEach((e) => Object.assign(MUS, e.musicas));
  const gestorV = canSeeScaleCoverage(member);
  const TRAJES = new Map((dados.trajes || []).map((t) => [String(t.event_id), { paleta: t.palette.id, tipo: t.mode, instrucoes: t.instructions || '', imagens: t.imagens || {}, p: { id: t.palette.id, nome: t.palette.name, cores: t.palette.colors.map((c) => [c.name, /^#[0-9a-f]{6}$/i.test(c.hex) ? c.hex : '#888888']), m: t.palette.mens_items || [], f: [], nota: t.palette.womens_note || '' } }]));
  const primeiro = String(member.name || '').trim().split(/\s+/)[0] || 'Membro';
  // as iniciais entram sem escape no desenho do artefato (topo): só letras
  const iniciais = (String(member.name || 'M').trim().split(/\s+/).map((p) => (p.match(/\p{L}/u) || [''])[0]).join('').slice(0, 2).toUpperCase()) || 'M';
  const D = {
    membro: { id: member.id, nome: member.name || 'Membro', primeiro, funcao: member.tag || member.instrument || '', iniciais, email: member.email || '', whats: member.phone || '', instrumentos: member.instruments || member.tag || '', desde: /^\d{4}/.test(String(member.created_at || '')) ? String(member.created_at).slice(0, 4) : '', workspace: String(member.workspace_id || ''), suporte: /^https:\/\/wa\.me\//.test(String(dados.suporte || '')) ? dados.suporte : '' },
    eventos: EVENTOS, trajes: [...new Map([...TRAJES.values()].map((t) => [t.p.id, t.p])).values()], musicas: MUS,
    historico: EVENTOS.filter((e) => e.status === 'confirmado' && e.data < localDay()).sort((a, b) => b.data.localeCompare(a.data)).map((e) => [e.data, e.cliente]),
    trajetoria: (() => { const r = Array(12).fill(0); const y = agoraFn().getFullYear(); EVENTOS.forEach((e) => { if (e.status === 'confirmado' && +e.data.slice(0, 4) === y) r[+e.data.slice(5, 7) - 1]++; }); return r; })(),
    bloqueios: dados.bloqueios || [],
  };
  // estado da interface por conta e workspace (aba, rolagem, mês, dia escolhido, estudadas)
  const CHAVE = 'harmonics:amethyst:v1:' + (member.id || 'anon') + ':' + (member.workspace_id || member.workspaceId || '');
  const safe = (s) => { try { return JSON.parse(s) || {}; } catch { return {}; } };
  // `estado` compartilhado: o núcleo é recriado quando os dados mudam, mas a interface (aba, mês, estudadas) continua
  const S = estadoUi || Object.assign({ estudadas: {} }, armazenamento ? safe(armazenamento.getItem(CHAVE)) : {});
  // marcas da versão anterior usavam o id do item (muda quando o cliente salva de novo): passam para a chave da música
  for (const e of EVENTOS) for (const [mid, m] of Object.entries(e.musicas)) {
    const antiga = e.id + ':' + mid; if (!(S.estudadas || {})[antiga]) continue;
    S.estudadas = { ...S.estudadas }; delete S.estudadas[antiga];
    if (!isStudied(S, e.id, m.chave)) Object.assign(S, markStudy(S, e.id, m.chave, 1)); // t=1: qualquer mudança já registrada no servidor vence
  }
  const subs = new Set(); let t;
  const save = () => { if (!armazenamento) return; clearTimeout(t); t = setTimeout(() => { try { armazenamento.setItem(CHAVE, JSON.stringify(S)); } catch { /* cota cheia: segue só em memória */ } }, 120); };
  const set = (p) => { Object.assign(S, p); save(); subs.forEach((f) => f(p)); };
  const sair = () => { if (armazenamento) armazenamento.removeItem(CHAVE); Object.keys(S).forEach((k) => delete S[k]); Object.assign(S, { estudadas: {}, estudoFila: {} }); };

  const agora = agoraFn;
  const iso = (d) => d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate());
  const hojeIso = () => iso(agora());
  const dataDe = (e) => new Date(e.data + 'T' + e.hora);
  const diasAte = (e) => Math.round((new Date(e.data + 'T00:00') - new Date(hojeIso() + 'T00:00')) / 864e5);
  const hm = (d) => p2(d.getHours()) + 'h' + (d.getMinutes() ? p2(d.getMinutes()) : '');
  const chegada = (e) => { const [h, m] = e.hora.split(':').map(Number); return p2((h + 22) % 24) + ':' + p2(m); }; // regra atual: início − 2 h
  const rotFuturo = (e) => { const n = diasAte(e); return n === 1 ? 'Amanhã' : 'Em ' + n + ' dias'; };
  // Duração efetiva (autorização do dono, 27/12): o evento fica em andamento até o término previsto pelos serviços, mais a folga
  // (event-time.mjs). Status concluído/cancelado do cadastro continuam valendo.
  function tempo(e) {
    if (e.cancelado) return { fase: 'cancelado', rot: 'Cancelado', ic: 'barra' };
    if (e.concluidoStatus) return { fase: 'concluido', rot: 'Concluído', ic: 'ok' };
    const f = faseNoTempo(dataDe(e), agora(), e.item || {});
    if (f.fase === 'fim') return { fase: 'concluido', rot: 'Concluído', ic: 'ok' };
    if (f.fase === 'andamento') return { fase: 'andamento', rot: 'Em andamento', det: 'Término previsto ' + hm(f.fim), ic: 'live' };
    if (f.fase === 'encerrando') return { fase: 'encerrando', rot: 'Encerrando', det: 'Término previsto ' + hm(f.fim), ic: 'live' };
    return diasAte(e) <= 0 ? { fase: 'hoje', rot: 'Hoje · ' + hm(dataDe(e)), det: 'Chegada ' + chegada(e).replace(':', 'h'), ic: 'relogio' } : { fase: 'futuro', rot: rotFuturo(e), ic: 'cal' };
  }
  const feito = (e) => ['concluido', 'cancelado'].includes(tempo(e).fase);
  const ativo = (e) => ['hoje', 'andamento', 'encerrando'].includes(tempo(e).fase);
  const estado = (e) => e.status;
  const part = (e) => (e.origem === 'global' ? 'geral' : e.status === 'pendente' ? 'convite' : e.status === 'recusado' ? 'recusado' : 'minha');
  const PART = { minha: { rot: 'Minha escala', curto: 'Minha', ic: 'okc' }, convite: { rot: 'Convite pendente', curto: 'Convite', ic: 'sino' }, recusado: { rot: 'Convite recusado', curto: 'Recusado', ic: 'barra' }, geral: { rot: 'Agenda geral', curto: 'Geral', ic: 'globo' } };
  // visibilidade: o servidor já entregou só o autorizado; a agenda é a do painel real
  const agenda = () => EV_AG.filter((e) => !e.cancelado);
  const visiveis = () => EVENTOS.filter((e) => !e.cancelado);
  const autorizados = () => agenda();
  const convitesPendentes = () => EV_PEND.slice();
  const futuros = (l) => l.filter((e) => !feito(e)).sort((a, b) => dataDe(a) - dataDe(b));
  const esteMes = () => { const a = agora(); return autorizados().filter((e) => { const d = new Date(e.data + 'T00:00'); return d.getMonth() === a.getMonth() && d.getFullYear() === a.getFullYear(); }); };
  const repDisponivel = (e) => e.repStatus === 'disponivel' && e.repertorio && e.repertorio.length > 0;
  const paraEstudar = () => futuros(autorizados()).filter(repDisponivel);
  const proximos = () => futuros(autorizados());
  const deHoje = () => autorizados().filter((e) => e.data === hojeIso());
  const semana = () => { const a = agora(); const seg = new Date(a); seg.setDate(a.getDate() - ((a.getDay() + 6) % 7)); return Array.from({ length: 7 }, (_, i) => { const d = new Date(seg); d.setDate(seg.getDate() + i); const di = iso(d); return { iso: di, n: d.getDate(), sigla: ['SEG', 'TER', 'QUA', 'QUI', 'SEX', 'SÁB', 'DOM'][i], tem: autorizados().some((e) => e.data === di), hoje: di === hojeIso() }; }); };
  // alertas operacionais: a política real (buildHome/coverage-policy); músico nunca recebe
  const veAlertas = () => gestorV;
  function alertas() {
    if (!veAlertas()) return [];
    const h = buildHome({ agendaItems: dados.agendaItems || [], repertorios: dados.repertorios || [], scaleRows: dados.scaleRows || [], member, now: dados.now ? new Date(dados.now) : new Date() });
    if (!h.attention) return [];
    const ev = (l) => l.map((i) => porId.get(String(i.eventId))).filter(Boolean);
    return [
      { id: 'vazia', rotulo: 'Escalas não montadas', tom: 'critico', lista: ev(h.attention.empty) },
      { id: 'parcial', rotulo: 'Escalas incompletas', tom: 'atencao', lista: ev(h.attention.partial) },
      { id: 'rep', rotulo: 'Repertórios pendentes', tom: 'atencao', lista: ev(h.attention.pending) },
      { id: 'rev', rotulo: 'Revisões de repertório', tom: 'atencao', lista: ev(h.attention.review) },
    ];
  }
  const coberturaRotulo = (e) => (!veAlertas() ? '' : e.cobertura === 'vazia' ? 'Escala não montada' : e.cobertura === 'parcial' ? 'Escala incompleta' : 'Escala completa');
  const busca = (q) => { const ids = new Set(searchEvents(authorizedEvents([...(dados.agendaItems || []), ...(dados.pendentes || [])]), q).map((i) => String(i.eventId))); return visiveis().filter((e) => ids.has(e.id)).sort((a, b) => dataDe(a) - dataDe(b)); };
  const doMes = (l, ym) => l.filter((e) => e.data.slice(0, 7) === ym).sort((a, b) => dataDe(a) - dataDe(b));
  const ymAtual = () => hojeIso().slice(0, 7);
  const somaMes = (ym, n) => { const [y, m] = ym.split('-').map(Number); const d = new Date(y, m - 1 + n, 1); return d.getFullYear() + '-' + p2(d.getMonth() + 1); };
  const ev = (id) => porId.get(String(id));
  // convites: o mesmo endpoint do portal (callback real)
  // resposta otimista (a interface muda na hora; os dados do servidor chegam em seguida e substituem este núcleo)
  function responder(id, acao) {
    const e = ev(id); if (!e) return; const ok = acao === 'accept';
    e.status = ok ? 'confirmado' : 'recusado'; e.origem = 'escala';
    // o gestor tem o mesmo evento na agenda e nos convites (cópias diferentes): tira dos convites pelo id
    for (let i = EV_PEND.length - 1; i >= 0; i--) if (EV_PEND[i].id === e.id) { EV_PEND[i].status = e.status; EV_PEND.splice(i, 1); }
    if (ok && !EV_AG.includes(e)) EV_AG.push(e);
    if (acoes.responder) acoes.responder(e.item, acao);
  }
  const musicasDe = (e) => (e.repertorio || []).flatMap((s) => s.ids.map((id) => ({ id, secao: s.nome })));
  const ordemLive = (e) => musicasDe(e).map((x) => x.id);
  const mus = (id) => MUS[id] || { titulo: String(id), artista: '', tom: '—', letra: [] };
  const estudada = (eid, mid) => isStudied(S, eid, (MUS[mid] || {}).chave || String(mid));
  function marcarEstudada(eid, mid) { set(markStudy(S, eid, (MUS[mid] || {}).chave || String(mid))); if (acoes.estudo) acoes.estudo(); }
  const progresso = (e) => { const l = musicasDe(e); return { feitas: l.filter((x) => estudada(e.id, x.id)).length, total: l.length }; };
  const NOTAS = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
  function transpor(tom, n) { const m = /^([A-G][b#]?)(m?)/.exec(tom || ''); if (!m) return tom; const eq = { Db: 'C#', 'D#': 'Eb', Gb: 'F#', 'G#': 'Ab', 'A#': 'Bb' }; const i = NOTAS.indexOf(eq[m[1]] || m[1]); return NOTAS[(i + n + 120) % 12] + m[2]; }
  const tom = (eid, mid) => mus(mid).tom;
  const comNoiva = (e) => musicasDe(e).filter((x) => mus(x.id).obsNoiva);
  const saudacao = () => { const h = agora().getHours(); return h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite'; };
  const dataLonga = (d) => DIAS[d.getDay()] + ', ' + d.getDate() + ' de ' + MESES[d.getMonth()];
  const dataCurta = (e) => { const d = new Date(e.data + 'T00:00'); return p2(d.getDate()) + '/' + p2(d.getMonth() + 1) + '/' + d.getFullYear(); };
  const diaSemana = (e) => DIAS[new Date(e.data + 'T00:00').getDay()];
  const mesNome = (y, m) => MESES[m] + ' ' + y;
  function contagem(e) { const tt = tempo(e); const tomC = { concluido: 'feito', cancelado: 'feito', hoje: 'hoje' }[tt.fase] || (diasAte(e) <= 7 ? 'perto' : 'longe'); return { txt: tt.rot, tom: tomC }; }
  const proto = { papel: gestorV ? 'gestor' : 'musico', data: 'real', regras: { A: false, B: false, C: false, D: false, E: false }, permTrajes: false };
  return {
    DIAS, MESES, agora, hojeIso, tempo, ativo, part, PART, minutos, podeTrajes: () => false, bibTrajes: () => [], traje: (e) => TRAJES.get(e.id) || null, gravarTraje: () => false, novaPaleta: () => null,
    D, S: () => S, proto, set, sub: (f) => subs.add(f), setProto: () => {}, trocaConta: () => {}, sair, EVENTOS, ev, estado, visiveis, agenda, convitesPendentes, convitesExpirados: () => [],
    autorizados, futuros, esteMes, paraEstudar, proximos, deHoje, semana, veAlertas, alertas, coberturaRotulo, busca, doMes, ymAtual, somaMes, responder, musicasDe, ordemLive, mus,
    estudada, marcarEstudada, progresso, transpor, tom, gravarTom: () => {}, comNoiva, repDisponivel, feito, diasAte, saudacao, dataLonga, dataCurta, diaSemana, mesNome, contagem,
    chegada, fimPrevisto: (e) => faseNoTempo(dataDe(e), agora(), e.item || {}).fim, gestor: () => gestorV, montaEscala: () => Boolean(member.isAdmin || member.canManageSchedules || member.can_manage_schedules), norm, p2, CHAVE,
  };
}
