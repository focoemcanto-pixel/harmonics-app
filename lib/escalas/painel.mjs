// Painel de Escalas: mesmas regras de cobertura e risco da tela /escalas, em funções puras
// para a tela Escalas e o resumo em Hoje lerem igual.
import { normalizeText, splitCsvLike } from '@/lib/templates-escala/templates-escala-match';
import { normalizeTimeStrict } from '@/lib/time/normalize-time';

const DIA = 86400000;
const inicioDoDia = (data) => new Date(data.getFullYear(), data.getMonth(), data.getDate());

export function diasAte(dataISO, hoje = new Date()) {
  if (!dataISO) return null;
  const evento = new Date(`${dataISO}T00:00:00`);
  if (Number.isNaN(evento.getTime())) return null;
  return Math.ceil((evento.getTime() - inicioDoDia(hoje).getTime()) / DIA);
}

export function etiquetaContato(contato) {
  const achado = [contato?.tag, contato?.category].find(Boolean);
  if (Array.isArray(achado)) return achado.join(', ');
  return String(achado || '').trim();
}

const CANCELADO = /^(cancel|cancelled|canceled|cancelado)/i;

function porEvento(lista) {
  const mapa = new Map();
  for (const item of lista) {
    const chave = String(item.event_id);
    if (!mapa.has(chave)) mapa.set(chave, []);
    mapa.get(chave).push(item);
  }
  return mapa;
}

const ACENTOS = { violao: 'violão', percussao: 'percussão', sax: 'sax', acordeao: 'acordeão', violao7: 'violão 7' };
/** Nome da função para leitura: a normalização antiga tira os acentos. */
export function nomeFuncao(funcao) {
  const texto = String(funcao || '').trim().split(' ').map((palavra) => ACENTOS[palavra.toLowerCase()] || palavra).join(' ');
  return texto ? texto[0].toUpperCase() + texto.slice(1) : '';
}

/** Uma vaga por função esperada: confirmado, aguardando ou vaga, e quem ocupa. */
export function lerVagas(esperadas, equipe, etiqueta = (item) => etiquetaContato(item.musician)) {
  return esperadas.map((funcao) => {
    const alvo = normalizeText(funcao);
    const candidatos = equipe.filter((item) => {
      const papel = normalizeText(item.role);
      const tag = normalizeText(etiqueta(item));
      return (papel && papel.includes(alvo)) || (tag && tag.includes(alvo));
    });
    const confirmado = candidatos.find((item) => item.status === 'confirmed');
    if (confirmado) return { funcao, estado: 'confirmado', item: confirmado };
    const aguardando = candidatos.find((item) => item.status === 'pending' || item.status === 'backup');
    if (aguardando) return { funcao, estado: 'aguardando', item: aguardando };
    return { funcao, estado: 'vaga', item: null };
  });
}

export function situacaoDaEscala(card) {
  if (card.totalMusicos === 0) return { chave: 'vazia', label: 'Sem equipe', tone: 'red', acao: 'Montar equipe' };
  if (card.missingCount > 0) {
    return { chave: 'incompleta', label: card.missingCount === 1 ? `Falta ${nomeFuncao(card.missing[0]).toLowerCase()}` : `Faltam ${card.missingCount} funções`, tone: 'red', acao: 'Completar' };
  }
  if (card.recusados > 0) {
    return { chave: 'recusa', label: card.recusados === 1 ? '1 recusa para revisar' : `${card.recusados} recusas para revisar`, tone: 'red', acao: 'Substituir' };
  }
  if (card.pendentes > 0) {
    return { chave: 'aguardando', label: card.pendentes === 1 ? 'Aguarda 1 resposta' : `Aguarda ${card.pendentes} respostas`, tone: 'amber', acao: 'Abrir equipe' };
  }
  return { chave: 'fechada', label: 'Equipe fechada', tone: 'emerald', acao: 'Abrir equipe' };
}

export function montarPainel({ eventos = [], escalas = [], invites = [], hoje = new Date() } = {}) {
  const escalasPorEvento = porEvento(escalas);
  const convitesPorEvento = porEvento(invites);

  return eventos
    .filter((evento) => {
      const dias = diasAte(evento.event_date, hoje);
      return dias === null || dias >= 0;
    })
    .filter((evento) => {
      const chave = String(evento.id);
      if (escalasPorEvento.has(chave) || convitesPorEvento.has(chave)) return true;
      // Show futuro sem ninguém escalado também aparece: é o que mais precisa de ação.
      return Boolean(evento.event_date) && !CANCELADO.test(String(evento.status || ''));
    })
    .map((evento) => {
      const items = escalasPorEvento.get(String(evento.id)) || [];
      const instrumentosEsperados = splitCsvLike(evento.instruments || evento.formation);
      const conta = (status) => items.filter((item) => item.status === status).length;
      const vagas = lerVagas(instrumentosEsperados, items);
      const missing = vagas.filter((vaga) => vaga.estado === 'vaga').map((vaga) => vaga.funcao);
      const pendentes = conta('pending');
      const recusados = conta('declined');
      const daysToEvent = diasAte(evento.event_date, hoje);
      const card = {
        eventId: evento.id,
        clientName: evento.client_name,
        eventDate: evento.event_date,
        eventTime: evento.event_time,
        locationName: evento.location_name,
        formation: evento.formation,
        instruments: evento.instruments,
        instrumentosEsperados,
        totalMusicos: items.length,
        convites: (convitesPorEvento.get(String(evento.id)) || []).length,
        confirmados: conta('confirmed'),
        pendentes,
        recusados,
        reservas: conta('backup'),
        vagas,
        missing,
        missingCount: missing.length,
        daysToEvent,
        isUpcomingRisk: daysToEvent !== null && daysToEvent >= 0 && daysToEvent <= 15
          && (pendentes > 0 || recusados > 0 || missing.length > 0 || items.length === 0),
        items,
      };
      card.aberta = items.length === 0 || pendentes > 0 || recusados > 0 || missing.length > 0;
      return { ...card, situacao: situacaoDaEscala(card) };
    })
    .sort((a, b) => instante(a) - instante(b));
}

function instante(card) {
  return card.eventDate ? new Date(`${card.eventDate}T${normalizeTimeStrict(card.eventTime) || '00:00'}`).getTime() : 0;
}

/** Quem já está em outro show na mesma data: id do músico → show. */
export function ocupadosNaData(painel, eventId) {
  const alvo = painel.find((card) => String(card.eventId) === String(eventId));
  const mapa = new Map();
  if (!alvo?.eventDate) return mapa;
  for (const card of painel) {
    if (card === alvo || card.eventDate !== alvo.eventDate) continue;
    for (const item of card.items) {
      if (['confirmed', 'pending'].includes(item.status)) mapa.set(String(item.musician_id), { nome: card.clientName, hora: String(card.eventTime || '').slice(0, 5) });
    }
  }
  return mapa;
}

// Cabos da mesa: cada família de instrumento tem sua cor, sempre com nome ao lado.
export const FAMILIAS = [
  ['voz', 'Voz', '#e9a92f', /voz|vocal|cantor/],
  ['cordas', 'Violão', '#fff6e2', /viol[aã]o|violonista|guitar|baixo/],
  ['teclas', 'Teclado', '#7f9a3a', /teclad|piano|pianista|keys/],
  ['arcos', 'Violino', '#3f86d6', /violin|viola|cello|violoncel/],
  ['sopros', 'Sopro', '#c07f45', /sax|flauta|trompete|clarinet|trombone/],
  ['percussao', 'Percussão', '#8fb7c9', /percuss|bateria|cajon|cajón/],
  ['outros', 'Outros', '#cfc6da', /./],
];

export function familiaDe(funcao) {
  const texto = normalizeText(funcao);
  return FAMILIAS.find(([, , , regra]) => regra.test(texto)) || FAMILIAS.at(-1);
}

/** Linhas (famílias presentes) × colunas (próximos shows) para a mesa de cabos. */
export function montarMesa(cards) {
  const presentes = new Set();
  const colunas = cards.map((card) => {
    const celulas = {};
    const lugares = {};
    for (const vaga of card.vagas) {
      const [chave] = familiaDe(vaga.funcao);
      presentes.add(chave);
      (lugares[chave] ||= []).push(vaga.estado);
      const antes = celulas[chave];
      const peso = { vaga: 2, aguardando: 1, confirmado: 0 };
      if (!antes || peso[vaga.estado] > peso[antes]) celulas[chave] = vaga.estado;
    }
    return { card, celulas, lugares, prontos: card.vagas.filter((vaga) => vaga.estado === 'confirmado').length, total: card.vagas.length };
  });
  return { linhas: FAMILIAS.filter(([chave]) => presentes.has(chave)), colunas };
}
