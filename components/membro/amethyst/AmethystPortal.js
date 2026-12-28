'use client';
// Portal do Membro 2.0 · Cortejo Amethyst, porte LITERAL do artefato aprovado (versão 1798248271-da0b).
// Os desenhistas do artefato (amethyst.js, amethyst-abas.js, comum3.js) e a casca (casca.js, do lab7.js) rodam como estão,
// servidos de public/membro/cortejo/ (ajustes listados em amethyst-manifest.json). Este componente só:
//  1) fornece #app e #aviso; 2) injeta o núcleo REAL (lib/membro/amethyst-nucleo.mjs) no lugar do nucleo.js fictício;
//  3) encaminha as ações do artefato para as funções reais do painel (convites, Maps, Live, escala, player, PDF, sair).
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import PlayerHarmonics from '@/components/membro/player/PlayerHarmonics';
import { createRealCore, linhasEscala } from '@/lib/membro/amethyst-nucleo.mjs';
import { buildWhatsAppMessage } from '@/lib/escalas/roster-whatsapp.mjs';
import { syncStudy } from '@/lib/membro/song-study.mjs';
import { amethystResetCss } from '@/lib/membro/amethyst-reset.mjs';
import { AMETHYST_VERSAO as VERSAO } from '@/lib/membro/amethyst-versao.mjs';

const BASE = '/membro/cortejo/';
// amethyst-reforma.*: telas da reforma de 27/12 (ficha do evento, Perfil, Repertório e player, Escala com fotos), sobre o porte literal
const SCRIPTS = ['comum3.js', 'casca.js', 'amethyst.js', 'amethyst-abas.js', 'amethyst-reforma.js'];
const CSS = ['base7.css', 'amethyst.css', 'amethyst-reforma.css'];

// estado da interface compartilhado entre núcleos (o núcleo é recriado a cada atualização de dados)
const estados = new Map();

function carrega(src) {
  return new Promise((ok, erro) => { const s = document.createElement('script'); s.src = src; s.async = false; s.dataset.amethyst = '1'; s.onload = ok; s.onerror = erro; document.body.appendChild(s); });
}

export default function AmethystPortal({ dados, acoes, extra = null, player = null }) {
  const raiz = useRef(null); const acoesRef = useRef(acoes); const dadosRef = useRef(dados); const pronto = useRef(false);
  const estudo = useRef({ pede: () => {}, agora: () => Promise.resolve() });
  const estudoCache = useRef(new Map());
  useEffect(() => { acoesRef.current = acoes; }, [acoes]);
  // estado do player real e da foto: o portal redesenha só o que depende deles (sem recarregar a aba)
  useEffect(() => { window.__AM_EXTRA = extra || {}; window.dispatchEvent(new Event('am-extra')); }, [extra]);

  // núcleo real sempre atualizado; a casca lê pelo proxy (HXN.create devolve uma fachada estável)
  useEffect(() => {
    dadosRef.current = dados;
    const m = dados.member || {}; const chave = (m.id || 'anon') + ':' + (m.workspace_id || m.workspaceId || '');
    if (!estados.has(chave)) estados.set(chave, null);
    const core = createRealCore(dados, { responder: (item, a) => acoesRef.current.responder?.(item, a, (ok, msg) => { const L = window.LAB && window.LAB.L; if (!L) return; L.aviso(msg); if (!ok) L.atualiza(); }), estudo: () => estudo.current.pede() }, typeof localStorage !== 'undefined' ? localStorage : null, estados.get(chave));
    estados.set(chave, core.S());
    window.__AM_CORE = core;
    // dados novos: a casca confere aba por aba e só troca o que mudou; a cena da Home continua montada
    if (pronto.current && window.LAB) window.LAB.L.sincroniza();
  }, [dados]);

  // músicas estudadas: a marca aparece na hora; sobe em segundo plano e traz o que foi marcado em outro aparelho
  const membroId = dados.member?.id || ''; const workspaceId = dados.member?.workspace_id || dados.member?.workspaceId || '';
  useEffect(() => {
    if (!membroId || !workspaceId) return undefined;
    let vivo = true, t = 0, emCurso = null, denovo = false, espera = 60000;
    const ciclo = async () => {
      const getSession = acoesRef.current?.sessao; if (!getSession) return;
      const core = () => window.__AM_CORE;
      const ok = await syncStudy({
        workspaceId, getSession, vigente: () => vivo && core()?.D.membro.id === membroId, ler: () => core().S(),
        aplicar: (p) => { const antes = JSON.stringify(core().S().estudadas); core().set(p); if (pronto.current && window.LAB && JSON.stringify(p.estudadas) !== antes) window.LAB.L.sincroniza(); },
      });
      if (ok) espera = 60000; else if (vivo && navigator.onLine !== false && Object.keys(core()?.S().estudoFila || {}).length) { pede(espera); espera = Math.min(espera * 2, 15 * 60000); }
    };
    const agora = () => { clearTimeout(t); if (emCurso) { denovo = true; return emCurso; } emCurso = ciclo().finally(() => { emCurso = null; if (denovo && vivo) { denovo = false; void agora(); } }); return emCurso; };
    const pede = (ms = 700) => { clearTimeout(t); t = setTimeout(agora, ms); };
    const visivel = () => { if (document.visibilityState === 'visible') pede(); };
    estudo.current = { pede: () => pede(), agora }; pede(1500);
    addEventListener('online', visivel); document.addEventListener('visibilitychange', visivel);
    return () => { vivo = false; clearTimeout(t); removeEventListener('online', visivel); document.removeEventListener('visibilitychange', visivel); estudo.current = { pede: () => {}, agora: () => Promise.resolve() }; };
  }, [membroId, workspaceId]);

  useEffect(() => {
    let vivo = true;
    // Devolve ao portal os padrões do navegador que o preflight do Tailwind altera (lista em lib/membro/amethyst-reset.mjs).
    let reset = document.querySelector('style[data-amethyst="reset"]');
    if (!reset) { reset = document.createElement('style'); reset.dataset.amethyst = 'reset'; reset.textContent = amethystResetCss(); document.head.appendChild(reset); }
    const links = CSS.map((f) => { let l = document.querySelector(`link[data-amethyst="${f}"]`); if (!l) { l = document.createElement('link'); l.rel = 'stylesheet'; l.href = BASE + f + '?v=' + VERSAO; l.dataset.amethyst = f; document.head.appendChild(l); } return l; });
    window.HXN = { create: () => new Proxy({}, { get: (_, k) => window.__AM_CORE[k] }) };
    // ponte das ações do artefato → funções reais. Devolve true quando a ação real substitui a simulação.
    window.__AM_ACOES = {
      // A equipe do músico não vem na carga do painel: a janela da Escala busca ao abrir (como no portal atual) e confere de novo a cada abertura.
      async equipe(id) {
        const e = window.__AM_CORE.ev(id); if (!e?.item || !acoesRef.current?.equipe) return {};
        try { const rows = await acoesRef.current.equipe(e.item); const x = window.__AM_CORE.ev(id); if (x) x.escala = linhasEscala(rows); return {}; }
        catch (err) { const x = window.__AM_CORE.ev(id); if (x && [401, 403, 404].includes(err?.status)) x.escala = []; return { erro: err?.status ? err.message : 'Sem conexão para buscar a escala agora.' }; }
      },
      fotoEscolhe(file) { acoesRef.current?.fotoEscolhe?.(file); },
      // central de estudo: letras/cifras/notas do acervo do Live (cache por evento nesta tela), salvar e tom
      async estudo(id, forca) {
        const c = estudoCache.current; if (!forca && c.has(id)) return c.get(id);
        const r = acoesRef.current?.estudo ? await acoesRef.current.estudo(id) : { erro: 'Indisponível.' };
        if (!r.erro) c.set(id, r); else if (c.has(id)) return { ...c.get(id), aviso: r.erro };
        return r;
      },
      async estudoSalva(id, itemId, tipo, texto) {
        const r = acoesRef.current?.estudoSalva ? await acoesRef.current.estudoSalva(id, itemId, tipo, texto) : { erro: 'Indisponível.' };
        if (!r.erro) estudoCache.current.set(id, r); return r;
      },
      async tom(itemId, tom) { return acoesRef.current?.tom ? acoesRef.current.tom(itemId, tom) : { erro: 'Indisponível.' }; },
      trata(k, a, L) {
        const A = acoesRef.current || {}; const id = a.dataset.id; const e = id ? window.__AM_CORE.ev(id) : null; const item = e && e.item;
        const linha = (mid) => String(mid || '').split(':').slice(1).join(':');
        switch (k) {
          case 'rota': if (item) A.rota?.(item); return true;
          case 'live': if (item) A.live?.(item); return true;
          case 'abre-mus': if (item) { L.fecha(true); A.live?.(item, linha(a.dataset.m)); } return true;
          case 'wa': { const d = String(a.dataset.tel || '').replace(/\D/g, ''); const mus = e?.escala?.[a.dataset.i]; if (d.length >= 10) window.open('https://wa.me/' + (d.length <= 11 ? '55' + d : d) + (mus ? '?text=' + encodeURIComponent(buildWhatsAppMessage({ name: mus.nome, role: mus.funcao, status: { confirmado: 'confirmed', pendente: 'pending' }[mus.st] || mus.st }, e.cliente)) : ''), '_blank', 'noopener,noreferrer'); else L.aviso('Sem WhatsApp cadastrado para este músico.'); return true; }
          case 'gerir-escala': if (item) { L.fecha(true); A.gerirEscala?.(item); } return true;
          case 'simula': {
            const t = a.dataset.t || '';
            if (/player/i.test(t)) { if (item) { L.fecha(true); A.player?.(item); } return true; }
            if (/pdf/i.test(t)) { if (item) A.pdf?.(item); return true; }
            return false;
          }
          case 'am-ref': { const r = L.S().amRef; if (item) A.referencia?.(item, linha(a.dataset.m), !(r && r.m === a.dataset.m)); return false; } // a interface do artefato segue (minibar)
          case 'am-ref-x': A.fechaReferencia?.(); return false;
          case 'am-ref2': if (item) A.referencia?.(item, linha(a.dataset.m), a.dataset.liga === '1'); return true; // reforma: liga/desliga pela situação real do player
          case 'notificacoes': if (A.notificacoes) A.notificacoes(); else L.irAba('pendentes'); return true; // o sino leva às Solicitações (os convites são as notificações do membro)
          case 'sair': { // sobe o que ainda está na fila (até 1,5 s) antes de apagar o estado do aparelho
            const fila = Object.keys(window.__AM_CORE.S().estudoFila || {}).length;
            const fim = () => { window.__AM_CORE.sair(); A.sair?.(); };
            if (fila) void Promise.race([estudo.current.agora(), new Promise((ok) => setTimeout(ok, 1500))]).then(fim, fim); else fim();
            return true;
          }
          // o player único (PlayerHarmonics) trata os próprios toques no React; nada aqui, senão cada toque valeria duas vezes
          case 'am-foto-rm': A.fotoRemove?.(); return true;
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

  // Player único (o mesmo do Live) dentro de #app, acima do dock. A casca pode refazer #app por inteiro; o nó do player
  // é sempre devolvido ao lugar (o React continua desenhando nele) e segue o tema escolhido no portal.
  const [palco, setPalco] = useState(null); const [tema, setTema] = useState('escuro');
  useEffect(() => {
    const app = raiz.current; if (!app) return undefined;
    const no = document.createElement('div'); no.className = 'am-player-raiz';
    const prende = () => { if (!no.isConnected) app.appendChild(no); const t = app.dataset.tema === 'claro' ? 'claro' : 'escuro'; setTema((v) => (v === t ? v : t)); };
    // nó externo ao React (dentro do #app da casca): só existe depois de montar
    // eslint-disable-next-line react-hooks/set-state-in-effect
    prende(); setPalco(no);
    const mo = new MutationObserver(prende); mo.observe(app, { childList: true, attributes: true, attributeFilter: ['data-tema'] });
    return () => { mo.disconnect(); no.remove(); };
  }, []);

  return (<>
    {palco && player ? createPortal(<PlayerHarmonics estado={player.estado} acao={player.acao} relogio={player.relogio} tema={tema} camada="member" />, palco) : null}
    {/* line-height: o html do app herda 1.5 do Tailwind; o artefato foi desenhado com 'normal' */}
    <div id="app" ref={raiz} className="app amethyst" style={{ lineHeight: 'normal' }} />
    <div id="aviso" role="status" aria-live="polite" style={{ lineHeight: 'normal' }} />
  </>);
}
