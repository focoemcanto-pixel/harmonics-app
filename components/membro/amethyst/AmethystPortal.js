'use client';
// Portal do Membro 2.0 · Cortejo Amethyst, porte LITERAL do artefato aprovado (versão 1798248271-da0b).
// Os desenhistas do artefato (amethyst.js, amethyst-abas.js, comum3.js) e a casca (casca.js, do lab7.js) rodam como estão,
// servidos de public/membro/cortejo/ (ajustes listados em amethyst-manifest.json). Este componente só:
//  1) fornece #app e #aviso; 2) injeta o núcleo REAL (lib/membro/amethyst-nucleo.mjs) no lugar do nucleo.js fictício;
//  3) encaminha as ações do artefato para as funções reais do painel (convites, Maps, Live, escala, player, PDF, sair).
import { useEffect, useRef } from 'react';
import { createRealCore } from '@/lib/membro/amethyst-nucleo.mjs';

const BASE = '/membro/cortejo/';
const SCRIPTS = ['comum3.js', 'casca.js', 'amethyst.js', 'amethyst-abas.js'];
const CSS = ['base7.css', 'amethyst.css'];
const VERSAO = '1798248271-da0b-r1';
// estado da interface compartilhado entre núcleos (o núcleo é recriado a cada atualização de dados)
const estados = new Map();

function carrega(src) {
  return new Promise((ok, erro) => { const s = document.createElement('script'); s.src = src; s.async = false; s.dataset.amethyst = '1'; s.onload = ok; s.onerror = erro; document.body.appendChild(s); });
}

export default function AmethystPortal({ dados, acoes }) {
  const raiz = useRef(null); const acoesRef = useRef(acoes); const dadosRef = useRef(dados); const pronto = useRef(false);
  useEffect(() => { acoesRef.current = acoes; }, [acoes]);

  // núcleo real sempre atualizado; a casca lê pelo proxy (HXN.create devolve uma fachada estável)
  useEffect(() => {
    dadosRef.current = dados;
    const m = dados.member || {}; const chave = (m.id || 'anon') + ':' + (m.workspace_id || m.workspaceId || '');
    if (!estados.has(chave)) estados.set(chave, null);
    const core = createRealCore(dados, { responder: (item, a) => acoesRef.current.responder?.(item, a, (ok, msg) => { const L = window.LAB && window.LAB.L; if (!L) return; L.aviso(msg); if (!ok) L.atualiza(); }) }, typeof localStorage !== 'undefined' ? localStorage : null, estados.get(chave));
    estados.set(chave, core.S());
    window.__AM_CORE = core;
    if (pronto.current && window.LAB) window.LAB.L.atualiza();
  }, [dados]);

  useEffect(() => {
    let vivo = true;
    // O artefato foi desenhado sobre os padrões do navegador; o app carrega o reset do Tailwind (@layer base: ol sem recuo,
    // margens zeradas, bordas 'solid'…). Esta regra sem especificidade e fora de camada anula só esse reset dentro do portal:
    // qualquer regra do artefato (especificidade ≥ 0 e carregada depois) continua vencendo. SVG fica de fora: 'revert'
    // descartaria os atributos de apresentação (fill/stroke) dos ícones.
    let reset = document.querySelector('style[data-amethyst="reset"]');
    if (!reset) { reset = document.createElement('style'); reset.dataset.amethyst = 'reset'; reset.textContent = ':where(#app, #aviso), :where(#app, #aviso) :where(:not(svg, svg *)), :where(#app, #aviso) ::before, :where(#app, #aviso) ::after { all: revert; }'; document.head.appendChild(reset); }
    const links = CSS.map((f) => { let l = document.querySelector(`link[data-amethyst="${f}"]`); if (!l) { l = document.createElement('link'); l.rel = 'stylesheet'; l.href = BASE + f + '?v=' + VERSAO; l.dataset.amethyst = f; document.head.appendChild(l); } return l; });
    window.HXN = { create: () => new Proxy({}, { get: (_, k) => window.__AM_CORE[k] }) };
    // ponte das ações do artefato → funções reais. Devolve true quando a ação real substitui a simulação.
    window.__AM_ACOES = {
      trata(k, a, L) {
        const A = acoesRef.current || {}; const id = a.dataset.id; const e = id ? window.__AM_CORE.ev(id) : null; const item = e && e.item;
        const linha = (mid) => String(mid || '').split(':').slice(1).join(':');
        switch (k) {
          case 'rota': if (item) A.rota?.(item); return true;
          case 'live': if (item) A.live?.(item); return true;
          case 'abre-mus': if (item) { L.fecha(true); A.live?.(item, linha(a.dataset.m)); } return true;
          case 'wa': { const d = String(a.dataset.tel || '').replace(/\D/g, ''); if (d.length >= 10) window.open('https://wa.me/' + (d.length <= 11 ? '55' + d : d), '_blank', 'noopener,noreferrer'); else L.aviso('Sem WhatsApp cadastrado para este músico.'); return true; }
          case 'gerir-escala': if (item) { L.fecha(true); A.gerirEscala?.(item); } return true;
          case 'simula': {
            const t = a.dataset.t || '';
            if (/player/i.test(t)) { if (item) { L.fecha(true); A.player?.(item); } return true; }
            if (/pdf/i.test(t)) { if (item) A.pdf?.(item); return true; }
            return false;
          }
          case 'am-ref': { const r = L.S().amRef; if (item) A.referencia?.(item, linha(a.dataset.m), !(r && r.m === a.dataset.m)); return false; } // a interface do artefato segue (minibar)
          case 'am-ref-x': A.fechaReferencia?.(); return false;
          case 'notificacoes': if (A.notificacoes) A.notificacoes(); else L.irAba('pendentes'); return true; // o sino leva às Solicitações (os convites são as notificações do membro)
          case 'sair': window.__AM_CORE.sair(); A.sair?.(); return true;
          case 'bloq-add': case 'bloq-sai': if (A.disponibilidade) A.disponibilidade(k, a.dataset.i); else L.aviso('Disponibilidade: use o cadastro central.'); return true;
          default: return false;
        }
      },
    };
    (async () => {
      // a casca e os desenhistas se ligam ao #app atual: recarregar os scripts a cada montagem
      document.querySelectorAll('script[data-amethyst]').forEach((s) => s.remove());
      for (const f of SCRIPTS) { if (!vivo) return; await carrega(BASE + f + '?v=' + VERSAO); }
      if (!vivo || !raiz.current) return;
      window.LAB.inicia(); pronto.current = true;
    })().catch((err) => { console.error('[AMETHYST][CARGA]', err); acoesRef.current.falhaCarga?.(err); });
    return () => { vivo = false; pronto.current = false; links.forEach((l) => l.remove()); reset.remove(); document.querySelectorAll('script[data-amethyst]').forEach((s) => s.remove()); document.documentElement.style.background = ''; delete window.__AM_ACOES; };
  }, []);

  return (<>
    {/* line-height: o html do app herda 1.5 do Tailwind; o artefato foi desenhado com 'normal' */}
    <div id="app" ref={raiz} className="app amethyst" style={{ lineHeight: 'normal' }} />
    <div id="aviso" role="status" aria-live="polite" style={{ lineHeight: 'normal' }} />
  </>);
}
