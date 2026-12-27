'use client';

// Player único do Harmonics (Portal do Membro e Harmonics Live): tela expandida (vídeo, controles, progresso, fila)
// e minibar que segue a navegação interna. Só interface: quem toca é o motor real (GlobalPlayer + YouTube IFrame API).
// Regras do provedor: o vídeo do YouTube fica sempre visível e nunca menor que 200×200 enquanto aberto (modo Compacto);
// Instagram toca pelo quadro oficial de incorporação, dentro do próprio quadro; outros links abrem no navegador.
import './player-harmonics.css';
import { useEffect, useRef, useState } from 'react';

const I = {
  play: <path d="M8 5.5v13l11-6.5z" fill="currentColor" />,
  pausa: <path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z" fill="currentColor" />,
  ant: <path d="M6 6h2v12H6zm3.5 6 8.5 6V6z" fill="currentColor" />,
  prox: <path d="M16 6h2v12h-2zM6 18l8.5-6L6 6z" fill="currentColor" />,
  recolhe: <path d="M9 6l6 6-6 6M19 5v14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />,
  x: <path d="M6 6l12 12M18 6 6 18" stroke="currentColor" strokeWidth="2" strokeLinecap="round" fill="none" />,
  reduz: <path d="M6 9l6 6 6-6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" fill="none" />,
  sai: <path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" fill="none" />,
};
const Ic = ({ n }) => <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">{I[n]}</svg>;
const pad = (n) => String(n).padStart(2, '0');
const mmss = (s) => { const v = Math.max(0, Math.floor(Number(s) || 0)); return `${Math.floor(v / 60)}:${pad(v % 60)}`; };
const MODO_KEY = 'hx-player-modo';
const RECOLHE_KEY = 'hx-player-recolhido';
const ROTULO = { youtube: 'YouTube', instagram: 'Instagram', link: 'Link' };

export default function PlayerHarmonics({ estado, acao, camada = 'member', fixo = false, tema = 'escuro', relogio = null }) {
  const p = estado || {}; const faixas = Array.isArray(p.faixas) ? p.faixas : [];
  const [modo, setModo] = useState(() => { try { const m = typeof window !== 'undefined' && localStorage.getItem(MODO_KEY); return m === 'compacto' ? 'compacto' : 'video'; } catch { return 'video'; } });
  const [t, setT] = useState({ t: 0, d: 0 });
  // minibar recolhido na lateral: só uma alça com o disco; a reprodução segue (nada é pausado ao recolher)
  const [recolhido, setRecolhido] = useState(() => { try { return typeof window !== 'undefined' && localStorage.getItem(RECOLHE_KEY) === '1'; } catch { return false; } });
  const recolhe = (v) => { setRecolhido(v); try { localStorage.setItem(RECOLHE_KEY, v ? '1' : '0'); } catch { /* sem armazenamento */ } };
  const alca = useRef(null); const barra = useRef(null); const focoApos = useRef('');
  const [arrasta, setArrasta] = useState(null);
  const tela = useRef(null); const atual = useRef(null); const abriu = useRef(false);
  const muda = (m) => { setModo(m); try { localStorage.setItem(MODO_KEY, m); } catch { /* sem armazenamento */ } };
  const f = faixas[p.i] || faixas[0] || {}; const prov = f.prov || 'youtube';
  const aberto = !!(p.aberto && faixas.length); const mini = !aberto && !!(p.mini && faixas.length);
  // foco ao abrir; a faixa atual entra à vista na fila
  useEffect(() => { if (aberto && !abriu.current) { abriu.current = true; requestAnimationFrame(() => tela.current?.focus({ preventScroll: true })); } if (!aberto) abriu.current = false; }, [aberto]);
  useEffect(() => { if (aberto) atual.current?.scrollIntoView?.({ block: 'nearest' }); }, [aberto, p.i]);
  useEffect(() => {
    if (!aberto) return undefined;
    const k = (e) => { if (e.key === 'Escape') acao?.('min'); };
    document.addEventListener('keydown', k); return () => document.removeEventListener('keydown', k);
  }, [aberto, acao]);
  // progresso (só YouTube): lê o tempo do motor real enquanto a tela está aberta
  useEffect(() => {
    if (!aberto || prov !== 'youtube' || !relogio) return undefined;
    const le = () => { const r = relogio() || {}; setT({ t: Number(r.t) || 0, d: Number(r.d) || 0 }); };
    le(); const id = setInterval(le, 500); return () => clearInterval(id);
  }, [aberto, prov, relogio, p.i]);

  // o portal sabe quando o minibar ocupa a parte de baixo (respiro das listas) e quando virou só a alça
  useEffect(() => {
    const raiz = document.documentElement; raiz.toggleAttribute('data-hxp-recolhido', mini && recolhido);
    if (focoApos.current === 'alca') alca.current?.focus({ preventScroll: true }); else if (focoApos.current === 'barra') barra.current?.focus({ preventScroll: true });
    focoApos.current = '';
    return () => raiz.removeAttribute('data-hxp-recolhido');
  }, [mini, recolhido]);

  if (!aberto && !mini) return null;
  const host = <div id="harmonics-visible-player-host" data-player-layer={camada} />;
  const ytToca = prov === 'youtube';
  const ant = <button type="button" data-k="ant" aria-label="Faixa anterior" disabled={p.i <= 0} onClick={() => acao?.('ant')}><Ic n="ant" /></button>;
  const prox = <button type="button" data-k="prox" aria-label="Próxima faixa" disabled={p.i >= faixas.length - 1} onClick={() => acao?.('prox')}><Ic n="prox" /></button>;

  if (mini && recolhido) {
    return (
      <div id="am-mb" className={`hxp hxp-recolhido${fixo ? ' hxp-fixo' : ''}`} data-tema={tema} role="region" aria-label="Player recolhido">
        <button type="button" ref={alca} className="hxp-alca" data-k="restaura" aria-label={`Mostrar o player: ${f.titulo || 'faixa'}${p.tocando ? ', tocando' : ''}`} onClick={() => { focoApos.current = 'barra'; recolhe(false); }}>
          <span className="am-mbd2" aria-hidden="true" data-on={String(!!p.tocando)} />
          {p.tocando ? <i className="hxp-ondas" aria-hidden="true"><b /><b /><b /></i> : null}
        </button>
      </div>
    );
  }

  if (mini) {
    return (
      <div id="am-mb" className={`hxp${fixo ? ' hxp-fixo' : ''}`} data-tema={tema} role="region" aria-label="Player">
        <span className="am-mbd2" aria-hidden="true" data-on={String(!!p.tocando)} />
        {p.video && ytToca ? <div className="am-mbv">{host}</div> : null}
        <button type="button" className="am-mbt2" data-k="abre" aria-label={`Abrir player: ${f.titulo || 'faixa'}`} onClick={() => acao?.('abre')}><b>{f.titulo}</b><small>{p.titulo || f.sub || 'Referência'}</small></button>
        {ant}
        {ytToca
          ? <button type="button" data-k="toca" aria-label={p.tocando ? 'Pausar' : 'Tocar'} onClick={() => acao?.('toca')}><Ic n={p.tocando ? 'pausa' : 'play'} /></button>
          : <button type="button" data-k="abre" aria-label={`Abrir ${ROTULO[prov] || 'referência'} no player`} onClick={() => acao?.('abre')}><Ic n="play" /></button>}
        {prox}
        <button type="button" ref={barra} className="hxp-recolhe" data-k="recolhe" aria-label="Recolher o player para a lateral (a música continua)" onClick={() => { focoApos.current = 'alca'; recolhe(true); }}><Ic n="recolhe" /></button>
        <button type="button" data-k="fecha" aria-label="Encerrar player" onClick={() => acao?.('fecha')}><Ic n="x" /></button>
      </div>
    );
  }

  const prog = arrasta != null ? arrasta : t.t;
  return (
    <section id="am-ply" ref={tela} tabIndex={-1} className={`hxp${fixo ? ' hxp-fixo' : ''}`} data-tema={tema} data-modo={ytToca ? modo : 'video'} data-prov={prov} data-on={p.tocando ? '1' : ''} role="dialog" aria-modal="true" aria-label="Player do repertório">
      <div className="hxp-mi">
        <header>
          <button type="button" className="fx" data-k="min" aria-label="Minimizar player" onClick={() => acao?.('min')}><Ic n="reduz" /></button>
          <p><small>Tocando agora</small><b className="am-plev">{p.titulo || 'Repertório'}</b></p>
          <button type="button" className="fx" data-k="fecha" aria-label="Encerrar player" onClick={() => acao?.('fecha')}><Ic n="x" /></button>
        </header>
        {ytToca ? (
          <div className="hxp-modo" role="group" aria-label="Tamanho do vídeo">
            <button type="button" aria-pressed={modo === 'video'} onClick={() => muda('video')}>Vídeo</button>
            <button type="button" aria-pressed={modo === 'compacto'} onClick={() => muda('compacto')}>Compacto</button>
          </div>
        ) : null}
        <div className="hxp-topo">
          <div className="am-plv">
            {ytToca ? <><span className="am-pld" aria-hidden="true" />{host}</> : null}
            {prov === 'instagram' && f.emb ? <iframe key={f.emb} src={f.emb} title={`Referência no Instagram: ${f.titulo || ''}`} loading="lazy" allow="encrypted-media; picture-in-picture; clipboard-write" referrerPolicy="strict-origin-when-cross-origin" sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox allow-presentation" /> : null}
            {!ytToca && !(prov === 'instagram' && f.emb) ? (
              <div className="hxp-ext"><p>{f.url ? 'Esta referência abre no site de origem.' : 'Esta faixa não tem referência para tocar.'}</p>{f.url ? <a className="hxp-bt" href={f.url} target="_blank" rel="noopener noreferrer">Abrir referência <Ic n="sai" /></a> : null}</div>
            ) : null}
          </div>
          <div>
            <div className="am-plt"><b>{f.titulo}</b>{f.sub ? <small>{f.sub}</small> : null}{f.nota ? <p>{f.nota}</p> : null}</div>
            {ytToca && t.d > 0 ? (
              <div className="hxp-bar">
                <span>{mmss(prog)}</span>
                <input type="range" min="0" max={Math.round(t.d)} step="1" value={Math.min(Math.round(prog), Math.round(t.d))} aria-label="Posição da música" aria-valuetext={`${mmss(prog)} de ${mmss(t.d)}`}
                  onChange={(e) => setArrasta(Number(e.target.value))} onPointerUp={(e) => { acao?.('seek', Number(e.currentTarget.value)); setArrasta(null); }} onKeyUp={(e) => { acao?.('seek', Number(e.currentTarget.value)); setArrasta(null); }} />
                <span>{mmss(t.d)}</span>
              </div>
            ) : null}
            <div className="am-plc" role="group" aria-label="Controles">
              {ant}
              {ytToca
                ? <button type="button" className="am-plp" data-k="toca" aria-label={p.tocando ? 'Pausar' : 'Tocar'} onClick={() => acao?.('toca')}><Ic n={p.tocando ? 'pausa' : 'play'} /></button>
                : <button type="button" className="am-plp" disabled aria-label={prov === 'instagram' ? 'Toque no vídeo do Instagram para tocar' : 'Abra a referência no site de origem'}><Ic n="play" /></button>}
              {prox}
            </div>
          </div>
        </div>
        {prov === 'instagram' ? <p className="hxp-ig">Toque no vídeo para tocar. {f.url ? <a className="hxp-bt2" href={f.url} target="_blank" rel="noopener noreferrer">Abrir no Instagram <Ic n="sai" /></a> : null}</p> : null}
        <section className="hxp-fila" aria-label="Fila do repertório">
          <h3>Fila <small>{p.i + 1} de {faixas.length}</small></h3>
          <ol className="am-pll">
            {faixas.map((x, i) => {
              const cur = i === p.i;
              return (
                <li key={x.id || i}>
                  <button type="button" ref={cur ? atual : null} data-k="faixa" data-i={i} aria-current={cur ? 'true' : undefined} onClick={() => acao?.('faixa', i)}>
                    <span className="am-n">{pad(i + 1)}</span>
                    <span><b>{x.titulo}</b>{x.sub ? <small>{x.sub}</small> : null}</span>
                    {x.prov && x.prov !== 'youtube' ? <span className="hxp-tag">{ROTULO[x.prov] || x.prov}</span> : null}
                    {cur ? <i className="am-eq" aria-hidden="true" data-on={String(!!p.tocando)}><s /><s /><s /></i> : null}
                  </button>
                </li>
              );
            })}
          </ol>
        </section>
        {ytToca ? <p className="am-nota">No iPhone, a imagem sobre imagem aparece pelo próprio vídeo quando o sistema permite.</p> : null}
      </div>
    </section>
  );
}
