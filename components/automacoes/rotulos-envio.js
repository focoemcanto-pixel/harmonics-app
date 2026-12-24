// Rótulos e formatos comuns às telas Automação e Envios: um nome, um telefone e uma data por coisa.

const FUSO = 'America/Sao_Paulo';

export const NOME_ORIGEM = {
  automation_center: 'Central de automação',
  invite_member: 'Convite de músico',
  contract_signed_admin: 'Contrato assinado',
  repertoire_review_released_client: 'Repertório liberado',
  legacy_send_invite: 'Convite',
  legacy_contract_signed: 'Contrato assinado',
};

export const PARA_QUEM = {
  musician: 'para o músico',
  member: 'para o músico',
  client: 'para o cliente',
  admin: 'para o admin',
  team: 'para a equipe',
  financial: 'para o financeiro',
};

// Troca identificadores técnicos (com sublinhado) pelo nome que a pessoa conhece.
export function legivel(texto) {
  return String(texto || '')
    .replace(/\bcron\b/gi, 'agendador')
    .replace(/\b[a-z]+(?:_[a-z]+)+\b/g, (chave) => NOME_ORIGEM[chave] || chave)
    .replace(/^./, (letra) => letra.toUpperCase());
}

// Nome do tipo de envio; identificador desconhecido não aparece cru.
export function nomeDoEnvio(log) {
  if (log?.rule_name) return legivel(log.rule_name);
  const origem = String(log?.source || '');
  return NOME_ORIGEM[origem] || (origem.includes('_') ? '' : legivel(origem));
}

export function formatarTelefone(numero) {
  if (!numero) return '-';
  const digits = String(numero).replace(/\D/g, '');
  if (digits.length === 13) {
    return `${digits.startsWith('55') ? '' : `+${digits.slice(0, 2)} `}(${digits.slice(2, 4)}) ${digits.slice(4, 9)}-${digits.slice(9)}`;
  }
  if (digits.length === 11) {
    return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`;
  }
  return numero;
}

function partes(isoString) {
  const data = new Date(isoString);
  if (Number.isNaN(data.getTime())) return null;
  const lidas = new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: FUSO,
  }).formatToParts(data);
  return Object.fromEntries(lidas.map((parte) => [parte.type, parte.value]));
}

// "23/12" ou "23/12 03:54". O ano só aparece quando não é o ano corrente.
export function dataCurta(isoString, comHora = false) {
  if (!isoString) return '-';
  const p = partes(isoString);
  if (!p) return '-';
  const anoAtual = partes(new Date().toISOString())?.year;
  const dia = p.year === anoAtual ? `${p.day}/${p.month}` : `${p.day}/${p.month}/${p.year.slice(2)}`;
  return comHora ? `${dia} ${p.hour}:${p.minute}` : dia;
}

// "23/12/2026 às 03:54"
export function dataCompleta(isoString) {
  if (!isoString) return '-';
  const p = partes(isoString);
  if (!p) return '-';
  return `${p.day}/${p.month}/${p.year} às ${p.hour}:${p.minute}`;
}
