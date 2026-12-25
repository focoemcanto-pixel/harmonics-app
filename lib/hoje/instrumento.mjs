// Ponte entre os dados reais do Harmonics e o artefato aprovado "Harmonics Hoje: Instrumento"
// (claude.ai, slug 26bbe4a0-6676-4951-931c-83af7faae6b0, versão 1797990258-8186). Sem DOM: testável.
import { diasAte, familiaDe, FAMILIAS } from '../escalas/painel.mjs';
import { registrarCache } from '../cache-sessao.js';

export const PASSO = 34; // graus entre dois shows no dial
export const INICIO = -119; // ângulo do primeiro show
export const MAX_SHOWS = 8;
const CANCELADO = /^cancel/i;
const ISO = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;

const vivo = (e) => e?.event_date && !CANCELADO.test(String(e.status || ''));

/** Próximos shows do dial e do tambor, com a situação real da equipe (quando a escala foi lida). */
export function montarShows(events = [], painel = [], hoje = new Date(), limite = MAX_SHOWS) {
  const porId = new Map(painel.map((card) => [String(card.eventId), card]));
  return events
    .filter((e) => vivo(e) && diasAte(e.event_date, hoje) >= 0)
    .sort((a, b) => `${a.event_date}${a.event_time || ''}`.localeCompare(`${b.event_date}${b.event_time || ''}`))
    .slice(0, limite)
    .map((e) => {
      const card = porId.get(String(e.id));
      return {
        id: e.id,
        data: e.event_date,
        hora: e.event_time || '',
        nome: e.client_name || 'Evento',
        local: e.location_name || '',
        formacao: e.formation || '',
        valor: Number(e.agreed_amount || 0),
        dias: diasAte(e.event_date, hoje),
        aberto: Boolean(card?.aberta),
        equipe: card?.situacao?.label || '',
      };
    });
}

const PIOR = { confirmado: 0, aguardando: 1, vaga: 2 };

/** Mesa de cabos da Hoje: colunas = shows dos próximos 20 dias (ou os próximos 7); linhas = funções presentes. */
export function colunasDaMesa(painel = [], hoje = new Date()) {
  const futuros = painel.filter((card) => (diasAte(card.eventDate, hoje) ?? -1) >= 0);
  const perto = futuros.filter((card) => diasAte(card.eventDate, hoje) <= 20);
  const escolhidos = (perto.length ? perto : futuros).slice(0, 7);
  const presentes = new Set();
  const colunas = escolhidos.map((card) => {
    const estados = {};
    for (const vaga of card.vagas || []) {
      const [chave] = familiaDe(vaga.funcao);
      presentes.add(chave);
      if (!estados[chave] || PIOR[vaga.estado] > PIOR[estados[chave]]) estados[chave] = vaga.estado;
    }
    const vagas = card.vagas || [];
    return {
      id: card.eventId,
      data: card.eventDate,
      nome: card.clientName || 'Evento',
      aberta: Boolean(card.aberta),
      situacao: card.situacao?.label || '',
      dias: diasAte(card.eventDate, hoje),
      estados,
      prontos: vagas.filter((v) => v.estado === 'confirmado').length,
      total: vagas.length,
    };
  });
  return { linhas: FAMILIAS.filter(([chave]) => presentes.has(chave)), colunas };
}

/** Busca da Hoje (lupa do artefato): shows não cancelados por nome ou local; próximos primeiro, depois os passados. */
export function buscarShows(events = [], q = '', hoje = new Date(), limite = 4) {
  const t = String(q || '').trim().toLowerCase();
  const todos = montarShows(events.filter((e) => vivo(e)), [], new Date(0), Infinity);
  const casa = todos.filter((s) => !t || `${s.nome} ${s.local}`.toLowerCase().includes(t)).map((s) => ({ ...s, dias: diasAte(s.data, hoje) }));
  const futuros = casa.filter((s) => s.dias >= 0); const passados = casa.filter((s) => s.dias < 0).reverse();
  return [...futuros, ...passados].slice(0, limite);
}

export function conflitoNaData(events = [], data = '') {
  if (!data) return null;
  return events.find((e) => vivo(e) && e.event_date === data) || null;
}

// Formações: fonte única do atalho da Hoje e do formulário completo de pré-contratos.
export const FORMACOES = ['Solo', 'Duo', 'Trio', 'Quarteto', 'Quinteto', 'Sexteto', 'Septeto'];
export const FORMACOES_RAPIDAS = ['Duo', 'Trio', 'Quarteto'];

// Rascunho do atalho entregue ao formulário completo pela memória da aba (nunca pela URL: nome e valor do
// cliente não vão para histórico, logs nem cabeçalhos). Lido uma vez; a troca de conta o descarta.
let rascunhoNovo = null;
registrarCache(() => { rascunhoNovo = null; });

/** O "Novo pré-contrato" do artefato termina no fluxo real de pré-contratos, já preenchido. */
export function entregarNovoPreContrato(dados = {}) {
  rascunhoNovo = { ...dados };
  return '/pre-contratos?novo=1';
}

/** Link antigo (dados na URL): mantido só para ler links já abertos; o atalho usa entregarNovoPreContrato. */
export function linkNovoPreContrato({ nome = '', data = '', valor = '', tipo = '', form = '' } = {}) {
  const p = new URLSearchParams({ novo: '1' });
  if (nome) p.set('cliente', nome);
  if (data) p.set('data', data);
  if (valor) p.set('valor', String(valor));
  if (tipo) p.set('tipo', tipo);
  if (form) p.set('formacao', form);
  return `/pre-contratos?${p.toString()}`;
}

export function formDeNovo(params) {
  if (!params || params.get('novo') !== '1') return null;
  const mem = rascunhoNovo;
  rascunhoNovo = null;
  const fonte = mem || {
    nome: params.get('cliente'), data: params.get('data'), valor: params.get('valor'), tipo: params.get('tipo'), form: params.get('formacao'),
  };
  const f = {};
  const nome = String(fonte.nome || '').trim().slice(0, 120);
  const data = String(fonte.data || '');
  const valor = String(fonte.valor ?? '');
  const tipo = String(fonte.tipo || '').trim().slice(0, 60);
  const form = String(fonte.form || '').trim();
  if (nome) f.client_name = nome;
  if (ISO.test(data)) f.event_date = data;
  if (/^\d{1,9}$/.test(valor)) f.agreed_amount = valor;
  if (tipo) f.event_type = tipo;
  if (mem?.tipoId && /^[\w-]{1,64}$/.test(String(mem.tipoId))) f.event_type_id = String(mem.tipoId);
  if (form && (!mem || FORMACOES.includes(form))) f.formation = form.slice(0, 40);
  const r = mem?.receptivo;
  const horas = Number(r?.horas);
  if (r && Number.isInteger(horas) && horas >= 1 && horas <= 6) {
    f.reception_hours = String(horas);
    if (FORMACOES.includes(r.form)) f.reception_formation = r.form;
    const instr = String(r.instrumentos || '').trim().slice(0, 120);
    if (instr) f.reception_instruments = instr;
  }
  return f;
}

/** Registros do Dinheiro: altura da tecla relativa ao maior mês (90% da coluna, como no artefato). */
export function escalaDosMeses(serie = []) {
  const topo = Math.max(0, ...serie.map((m) => Number(m.receitaContratada || 0)));
  return serie.map((m) => {
    const v = Number(m.receitaContratada || 0);
    return { ...m, valor: v, h: topo ? Math.round((v / topo) * 0.9 * 1000) / 1000 : 0, mil: String(Math.round(v / 100) / 10).replace('.', ',') };
  });
}
