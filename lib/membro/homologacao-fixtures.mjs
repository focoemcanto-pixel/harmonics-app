// Homologação do Membro 2.0 (autorização do dono, 27/12): dados FICTÍCIOS no formato real do painel, sem banco.
// Serve só a rota /membro-homologacao, que existe apenas fora do domínio de produção (homologacao-host.mjs).
// Retirar antes de publicar (ver PLANO-CONCLUSAO.md).
import { OUTFIT_PRESETS } from '../outfits/outfit-policy.mjs';

export const W_HOMOLOG = '00000000-0000-4000-8000-00000000a001';
const uid = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const somaDias = (iso, n) => { const d = new Date(iso + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
export const hojeBahia = (agora = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Bahia' }).format(agora);

// momentos do relógio no dia do evento das 16h (marcado 16h, começou 16h30: o relato do dono)
export const MOMENTOS = { antes: '15:10', andamento: '16:40', encerrando: '17:15', concluido: '17:45' };

const slug = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const PALETAS = OUTFIT_PRESETS.map((p, i) => ({ id: uid(900 + i), ...p }));
const paleta = (nome) => PALETAS.find((p) => p.name === nome);
const imagens = (p) => ({ masculino: `/membro/homologacao/trajes/${slug(p.name)}-masculino.webp`, feminino: `/membro/homologacao/trajes/${slug(p.name)}-feminino.webp` });
const traje = (ev, nome, mode, instructions) => { const p = paleta(nome); return { event_id: ev, mode, instructions, palette: { id: p.id, name: p.name, colors: p.colors, mens_items: p.mens_items, womens_note: p.womens_note }, imagens: imagens(p) }; };

const mus = (ev, n, momento, musica, artists, musicalKey, o = {}) => ({ id: `${ev}-r${n}`, repertoire_item_id: `${ev}-r${n}`, item_order: n, musica, artists, momento, musicalKey, quemEntra: o.quem || '', observacao: o.noiva || '' });

export function fixtures({ hoje = hojeBahia(), papel = 'musico', momento = 'andamento' } = {}) {
  const E1 = uid(101), E2 = uid(102), E3 = uid(103), E4 = uid(104), E5 = uid(105);
  const EU = uid(201), MARINA = uid(202), PAULA = uid(203), CAIO = uid(204);
  const gestor = papel === 'gestor';
  const member = { id: EU, name: 'Lucas Andrade', email: 'lucas.teste@exemplo.com', phone: '(71) 90000-0000', tag: 'Vocal Masculino', instruments: 'Voz, Violão', created_at: '2022-03-01', workspace_id: W_HOMOLOG, isAdmin: gestor, canManageSchedules: gestor, can_manage_schedules: gestor };
  const base = (id, o) => ({ id: 'c-' + id, eventId: id, inviteStatus: 'confirmed', isPersonalInvite: true, isGlobalAgenda: false, eventStatus: 'active', isDone: false, repertorioItems: [], repertoireConfig: null, serviceSpecs: [], ...o });
  const REP1 = [
    mus(E1, 1, 'Antessala', 'River Flows in You', 'Yiruma', 'A'), mus(E1, 2, 'Antessala', 'Perfect', 'Ed Sheeran', 'G#'),
    mus(E1, 3, 'Cortejo', 'Canon in D', 'Pachelbel', 'D', { quem: 'Padrinhos' }), mus(E1, 4, 'Cortejo', 'A Thousand Years', 'Christina Perri', 'A#', { quem: 'Noiva', noiva: 'Começar só quando a porta abrir; segurar o primeiro acorde até ela aparecer.' }),
    mus(E1, 5, 'Cerimônia', 'Ave Maria', 'Schubert', 'F', { quem: 'Alianças' }), mus(E1, 6, 'Cerimônia', 'Aleluia', 'Leonard Cohen', 'C', { noiva: 'Versão curta, só dois refrões.' }),
    mus(E1, 7, 'Saída', 'Celebration', 'Kool & The Gang', 'G#'), mus(E1, 8, 'Saída', 'Marry You', 'Bruno Mars', 'F'),
  ];
  const agendaItems = [
    base(E1, { clientName: 'Helena & Rafael', eventDate: hoje, eventTime: '16:00', locationName: 'Igreja de Santo Antônio Além do Carmo, Salvador', formation: 'Duo', instruments: 'Voz, Teclado', suggestedRoleName: 'Vocal Masculino',
      hasAntesala: true, antesalaDurationMinutes: 30, bandNotes: 'Entrada da noiva pela lateral; aguardar o sinal do cerimonialista antes do cortejo.', bandNotesUpdatedBy: 'Marques', bandNotesUpdatedAt: somaDias(hoje, -2) + 'T10:00:00-03:00',
      serviceSpecs: [{ id: 'primary', kind: 'primary', label: 'Cerimônia', formation: 'Duo', roles: 'Voz, Teclado', duration_minutes: null }, { id: 'antessala', kind: 'antessala', label: 'Antessala', formation: 'Solo', roles: 'Teclado', duration_minutes: 30 }],
      repertoireConfig: { status: 'FINALIZADO', general_notes: 'Volume baixo durante os votos.', ante_room_notes: 'Instrumental leve enquanto os convidados chegam.', exit_notes: 'Saída animada, puxar palmas.' }, repertorioItems: REP1 }),
    base(E2, { clientName: 'Beatriz & Tiago', eventDate: somaDias(hoje, 3), eventTime: '19:00', locationName: 'Villa Bahia, Pelourinho', formation: 'Trio', instruments: 'Voz, Violino, Violoncelo', suggestedRoleName: 'Vocal Masculino',
      hasReception: true, receptionHours: 2, reception_formation: 'Duo', hasSound: true,
      serviceSpecs: [{ id: 'primary', kind: 'primary', label: 'Cerimônia', formation: 'Trio', roles: 'Voz, Violino, Violoncelo', duration_minutes: null }, { id: 'reception', kind: 'reception', label: 'Receptivo', formation: 'Duo', roles: 'Voz, Violão', duration_minutes: 120 }],
      repertoireConfig: { status: 'EM_ANDAMENTO' } }),
    base(E3, { clientName: 'Formatura Medicina', eventDate: somaDias(hoje, 9), eventTime: '20:00', locationName: 'Centro de Convenções Salvador', formation: 'Quarteto', instruments: 'Voz, Piano, Violino, Violoncelo', isPersonalInvite: false, isGlobalAgenda: true, inviteStatus: '' }),
    base(E4, { clientName: 'Clara & Bruno', eventDate: somaDias(hoje, 6), eventTime: '17:00', locationName: 'Casa de Itapuã', formation: 'Duo', instruments: 'Voz, Violão', eventStatus: 'cancelled' }),
    // trajetória: participações anteriores (só confirmadas contam no Perfil)
    ...[-12, -27, -41, -63, -88, -120, -150, -190, -230].map((n, i) => base(uid(300 + i), { clientName: ['Ana & Leo', 'Júlia & Pedro', 'Marina & Davi', 'Bodas de Ouro Souza', 'Luísa & Caio', 'Renata & Igor', 'Camila & Enzo', 'Formatura Direito', 'Lara & Miguel'][i], eventDate: somaDias(hoje, n), eventTime: '16:00', locationName: 'Salvador', formation: 'Duo', instruments: 'Voz, Teclado', isDone: true })),
  ];
  const pendentes = [base(E5, { clientName: 'Sofia & André', eventDate: somaDias(hoje, 20), eventTime: '16:30', locationName: 'Mosteiro de São Bento, Salvador', formation: 'Trio', instruments: 'Voz, Violino, Teclado', inviteStatus: 'pending', suggestedRoleName: 'Vocal Masculino', sentAt: somaDias(hoje, -1) + 'T09:00:00-03:00' })];
  const linha = (ev, id, name, role, status, phone) => ({ id: ev + '-' + id, event_id: ev, musician_id: id, name, musician_name: name, role, status, musician_phone: phone, is_active: true });
  const scaleRows = [
    linha(E1, EU, 'Lucas Andrade', 'Vocal Masculino', 'confirmed', '71900000000'), linha(E1, MARINA, 'Marina Costa', 'Teclado', 'confirmed', '71900000001'),
    linha(E2, EU, 'Lucas Andrade', 'Vocal Masculino', 'confirmed', '71900000000'), linha(E2, PAULA, 'Paula Reis', 'Violino', 'pending', '71900000002'), linha(E2, CAIO, 'Caio Nunes', 'Violoncelo', 'confirmed', '71900000003'),
  ];
  const trajes = [traje(E1, 'Branco e bege', 'obrigatorio', 'Sapato marrom engraxado. Sem gravata.'), traje(E2, 'Azul-marinho e preto', 'referencia', 'Paleta de referência; tecidos leves.')];
  const hora = MOMENTOS[momento];
  return { member, agendaItems, pendentes, recusados: [], repertorios: [], scaleRows, bloqueios: [[somaDias(hoje, 14), '']], trajes, now: hora ? `${hoje}T${hora}:00-03:00` : undefined, paletas: PALETAS };
}
