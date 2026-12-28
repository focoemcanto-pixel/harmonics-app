'use client';
// Portal do Membro 2.0 com dados fictícios: mesmas telas e mesmo núcleo do /membro, sem banco e sem conta.
// Cenários por endereço: ?papel=gestor (alertas de gestão) · ?momento=antes|andamento|encerrando|concluido|real (relógio do dia do evento das 16h).
// Player e foto são simulados aqui (no /membro real usam o motor de vídeo e a rota de foto de verdade).
import { Suspense, useCallback, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import AmethystPortal from '../../components/membro/amethyst/AmethystPortal';
import { fixtures, hojeBahia } from '@/lib/membro/homologacao-fixtures.mjs';
import '../../components/membro/cortejo/cortejo.css';

const CENARIOS = [
  ['Músico · evento das 16h em andamento (16h40)', '?momento=andamento'],
  ['Músico · antes da cerimônia (15h10)', '?momento=antes'],
  ['Músico · encerrando (17h15)', '?momento=encerrando'],
  ['Músico · concluído (17h45)', '?momento=concluido'],
  ['Gestor · alertas de gestão (16h40)', '?papel=gestor&momento=andamento'],
  ['Relógio real', '?momento=real'],
];

function lerAcervo(base, acervo, pode, id) {
  const ev = base.agendaItems.find((i) => i.eventId === id); const porItem = {};
  (ev?.repertorioItems || []).forEach((m) => { const d = acervo.get(String(m.id)) || {}; porItem[String(m.id)] = { letra: d.letra || '', cifra: d.cifra || '', notas: d.notas || '', tom: m.musicalKey || '' }; });
  return { pode: !!pode, porItem, papel: pode ? 'Líder' : 'Músico' };
}

function Portal() {
  const q = useSearchParams(); const papel = q.get('papel') === 'gestor' ? 'gestor' : 'musico'; const momento = q.get('momento') || 'andamento';
  const base = useMemo(() => fixtures({ hoje: hojeBahia(), papel, momento }), [papel, momento]);
  const [pend, setPend] = useState(base.pendentes); const [agenda, setAgenda] = useState(base.agendaItems); const [bloq, setBloq] = useState(base.bloqueios);
  const [pl, setPl] = useState({ aberto: false, mini: false, i: 0, tocando: false, titulo: '', faixas: [] });
  // central de estudo fictícia: letra e cifra inventadas (sem obra protegida); gestor edita, músico só lê (regra do Live)
  const [acervo] = useState(() => { const mapa = new Map(); const ev = base.agendaItems.find((i) => (i.repertorioItems || []).length); if (ev) { const [a, b] = ev.repertorioItems; if (a) mapa.set(String(a.id), { letra: 'Primeiro verso de teste, só para homologação\nA luz da tarde entra pela nave\n\nRefrão de teste\nCada data, um novo encontro\n\nEstrofe 2 de teste\nA luz da tarde entra pela nave\nCada passo leva ao altar\nO som acompanha quem chega\n\nEstrofe 3 de teste\nA luz da tarde entra pela nave\nCada passo leva ao altar\nO som acompanha quem chega\n\nEstrofe 4 de teste\nA luz da tarde entra pela nave\nCada passo leva ao altar\nO som acompanha quem chega\n\nEstrofe 5 de teste\nA luz da tarde entra pela nave\nCada passo leva ao altar\nO som acompanha quem chega\n\nEstrofe 6 de teste\nA luz da tarde entra pela nave\nCada passo leva ao altar\nO som acompanha quem chega\n\nEstrofe 7 de teste\nA luz da tarde entra pela nave\nCada passo leva ao altar\nO som acompanha quem chega', cifra: 'G        D/F#      Em\nPrimeiro verso de teste\nC         G/B      Am   D\nA luz da tarde entra pela nave\n\nG        D/F#      Em\nEstrofe 2 de teste\nC         G/B      Am   D\nCada passo leva ao altar\n\nG        D/F#      Em\nEstrofe 3 de teste\nC         G/B      Am   D\nCada passo leva ao altar\n\nG        D/F#      Em\nEstrofe 4 de teste\nC         G/B      Am   D\nCada passo leva ao altar\n\nG        D/F#      Em\nEstrofe 5 de teste\nC         G/B      Am   D\nCada passo leva ao altar\n\nG        D/F#      Em\nEstrofe 6 de teste\nC         G/B      Am   D\nCada passo leva ao altar\n\nG        D/F#      Em\nEstrofe 7 de teste\nC         G/B      Am   D\nCada passo leva ao altar', notas: 'Entrada lenta; segurar a fermata no fim.' }); if (b) mapa.set(String(b.id), { letra: 'Letra fictícia da segunda música\nPara conferir a rolagem e o tamanho do texto', cifra: '', notas: '' }); } return mapa; });
  const pode = base.member && (base.member.isAdmin || base.member.canManageSchedules);
  const [foto, setFoto] = useState({ src: '', elegivel: true, ocupado: false, msg: '', lida: true }); const fotoUrl = useRef('');
  const aviso = (t) => { const L = window.LAB && window.LAB.L; if (L) L.aviso(t); };
  const faixas = (item) => (item.repertorioItems || []).map((m) => ({ titulo: m.musica, sub: m.momento, nota: m.observacao || '', id: String(m.id), prov: 'youtube', emb: '', url: '' }));
  const dados = useMemo(() => ({ ...base, agendaItems: agenda, pendentes: pend, bloqueios: bloq, suporte: 'https://wa.me/5571900000000?text=' + encodeURIComponent('Homologação: teste do suporte.') }), [base, agenda, pend, bloq]);
  // todas as ações só usam setters estáveis e os dados do cenário: o objeto muda só quando o cenário muda
  const acoes = useMemo(() => ({
    responder: (item, a, fim) => { setTimeout(() => { setPend((l) => l.filter((x) => x.eventId !== item.eventId)); if (a === 'accept') setAgenda((l) => [...l, { ...item, inviteStatus: 'confirmed' }]); fim?.(true, a === 'accept' ? 'Convite aceito com sucesso.' : 'Convite recusado com sucesso.'); }, 350); },
    equipe: async (item) => { await new Promise((ok) => setTimeout(ok, 300)); return base.scaleRows.filter((r) => r.event_id === item.eventId); },
    rota: (item) => aviso('Maps: ' + item.locationName + ' (homologação: não abre o mapa).'),
    live: () => aviso('Harmonics Live: teste no /membro com um evento real de teste.'),
    gerirEscala: () => aviso('Montar escala: abre o editor de escala do painel (homologação: simulado).'),
    pdf: () => aviso('PDF do repertório: abre o arquivo enviado pelo cliente (homologação: simulado).'),
    player: (item) => setPl({ aberto: true, mini: false, i: 0, tocando: false, titulo: item.clientName, faixas: faixas(item) }),
    referencia: (item, rowId, liga) => setPl((p) => { if (!liga) return { ...p, tocando: false }; const f = faixas(item); return { aberto: false, mini: true, tocando: true, titulo: item.clientName, faixas: f, i: Math.max(0, f.findIndex((x) => x.id === rowId)) }; }),
    fechaReferencia: () => setPl({ aberto: false, mini: false, i: 0, tocando: false, titulo: '', faixas: [] }),
    playerAcao: (k, i) => setPl((p) => {
      if (k === 'toca') return { ...p, tocando: !p.tocando }; if (k === 'prox') return { ...p, i: Math.min(p.faixas.length - 1, p.i + 1) }; if (k === 'ant') return { ...p, i: Math.max(0, p.i - 1) };
      if (k === 'seek') return p;
      if (k === 'faixa') return { ...p, i: Number(i) || 0, tocando: true }; if (k === 'min') return { ...p, aberto: false, mini: true }; if (k === 'abre') return { ...p, aberto: true, mini: false };
      return { aberto: false, mini: false, i: 0, tocando: false, titulo: '', faixas: [] };
    }),
    fotoEscolhe: (file) => { if (fotoUrl.current) URL.revokeObjectURL(fotoUrl.current); fotoUrl.current = URL.createObjectURL(file); setFoto({ src: fotoUrl.current, elegivel: true, ocupado: false, msg: 'Foto de teste: fica só neste aparelho (no app real passa pelo recorte e vai para o cadastro).', lida: true }); },
    estudo: async (id) => { await new Promise((ok) => setTimeout(ok, 250)); return lerAcervo(base, acervo, pode, id); },
    estudoSalva: async (id, itemId, tipo, texto) => { if (!pode) return { erro: 'Só quem conduz o Live pode editar letras e cifras.' }; if (!String(texto || '').trim()) return { erro: 'Escreva o conteúdo antes de salvar.' }; const d = { ...(acervo.get(String(itemId)) || {}) }; d[tipo] = texto; acervo.set(String(itemId), d); return lerAcervo(base, acervo, pode, id); },
    tom: async (itemId, tom) => { await new Promise((ok) => setTimeout(ok, 200)); setAgenda((l) => l.map((i) => ({ ...i, repertorioItems: (i.repertorioItems || []).map((m) => (String(m.id) === String(itemId) ? { ...m, musicalKey: tom } : m)) }))); return { ok: true, tom }; },
    fotoRemove: () => { setFoto({ src: '', elegivel: true, ocupado: false, msg: 'Foto removida.', lida: true }); },
    sair: () => aviso('Sair da conta: no app real limpa este aparelho e volta ao login.'),
    sessao: async () => null,
    disponibilidade: (k, i) => { if (k === 'bloq-sai') setBloq((l) => l.filter((_, j) => j !== Number(i))); else { setBloq((l) => [...l, [new Date(Date.now() + 30 * 864e5).toISOString().slice(0, 10), '']]); aviso('Data bloqueada (homologação).'); } },
  }), [base, acervo, pode]);
  const extra = useMemo(() => ({ player: { ...pl, video: false }, foto }), [pl, foto]);
  // o mesmo player único do app; aqui sem motor de vídeo (dados fictícios), o palco mostra o disco
  const player = useMemo(() => ({ estado: extra.player, acao: (k, i) => acoes.playerAcao(k, i), relogio: null }), [extra.player, acoes]);
  const [menu, setMenu] = useState(false); const fecha = useCallback(() => setMenu(false), []);
  return (<>
    <AmethystPortal dados={dados} acoes={acoes} extra={extra} player={player} />
    <button type="button" onClick={() => setMenu(true)} style={{ position: 'fixed', zIndex: 300, top: '50%', right: 0, writingMode: 'vertical-rl', padding: '8px 2px', borderRadius: '8px 0 0 8px', border: '1px solid #D5B6FF40', borderRight: 0, background: '#100B1Bb3', color: '#D5B6FF', font: '700 9px/1 system-ui, sans-serif', letterSpacing: '.1em', opacity: .8 }} aria-label="Homologação: dados fictícios. Abrir cenários">TESTE · DADOS FICTÍCIOS</button>
    {menu ? <div role="dialog" aria-modal="true" aria-label="Cenários de homologação" onClick={(e) => { if (e.target === e.currentTarget) fecha(); }} style={{ position: 'fixed', inset: 0, zIndex: 400, display: 'flex', alignItems: 'flex-end', background: '#0009' }}>
      <div style={{ width: '100%', padding: '18px 18px calc(18px + env(safe-area-inset-bottom))', borderRadius: '20px 20px 0 0', background: '#251A36', color: '#F8F3FF', font: '15px/1.4 system-ui, sans-serif' }}>
        <p style={{ margin: '0 0 4px', fontWeight: 700 }}>Cenários de homologação</p>
        <p style={{ margin: '0 0 12px', color: '#C9BEDA', fontSize: 14 }}>Dados fictícios, sem banco. O evento de hoje está marcado para as 16h; o relógio muda o estado dele.</p>
        {CENARIOS.map(([r, h]) => <a key={h} href={'/membro-homologacao' + h} style={{ display: 'block', minHeight: 44, padding: '11px 14px', marginBottom: 6, borderRadius: 14, background: '#2E2142', color: '#F8F3FF', textDecoration: 'none' }}>{r}</a>)}
        <button type="button" onClick={fecha} style={{ width: '100%', minHeight: 48, marginTop: 6, borderRadius: 14, background: '#843BD2', color: '#fff', fontWeight: 600 }}>Fechar</button>
      </div></div> : null}
  </>);
}

export default function Homologacao() {
  return <Suspense fallback={null}><Portal /></Suspense>;
}
