// CORTEJO AMETHYST · demais abas. Cada aba tem um gesto próprio ligado à função (não decoração):
// Solicitações = convite lacrado (o selo marca a resposta e o convite voa para a Agenda); Agenda = espelho de violino
// (o arco vai até a data e as cordas mostram quem participa); Repertórios = vinil (o disco sai da capa e gira com o
// progresso do estudo); Perfil = teclado (cada tecla é um mês da trajetória). Escala = formação em perspectiva. Live sóbrio.
(() => {
  const A = DIR.amethyst; const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const dd = (o) => `${String(o.dia).padStart(2, '0')}/${String(o.d.getMonth() + 1).padStart(2, '0')}`;
  const cab = (L, sob, tit, sub) => `<header class="am-cab">${A.topo(L, sob)}<h1>${tit}</h1>${sub ? `<p>${sub}</p>` : ''}</header>`;
  const ocasiao = (e) => e.ocasiao || (e.cliente.includes(' & ') ? 'casamento' : 'casamento');

  // ---------- SOLICITAÇÕES · convite lacrado
  A.pendentes = function (L, l) {
    return `<div class="am-pad">${cab(L, 'Solicitações', 'Convites', l.length ? `${l.length} aguardando sua resposta` : '')}
      ${l.length ? l.map((o, i) => `<article class="am-conv${i ? ' am-conv-s' : ''}" data-id="${o.id}"><div class="am-env" aria-hidden="true"><b class="am-h">H</b></div>
        <div class="am-cc"><p class="am-sit"><span class="sit" data-c="convite">${L.ic('sino')}Pendente</span><small>Enviado em ${o.enviado}</small></p>
        <h2>${esc(o.e.cliente)}</h2>${o.funcao ? `<p class="am-fn">${L.ic(L.instr(o.funcao))}<span>Sua função: <b>${esc(o.funcao)}</b></span></p>` : ''}
        <dl class="am-fatos"><div><dt>Data</dt><dd>${o.sem.slice(0, 3)}, ${dd(o)}</dd></div><div><dt>Horário</dt><dd>${o.hora}</dd></div><div><dt>Chegada</dt><dd>${o.cheg}</dd></div><div><dt>Formação</dt><dd>${esc(o.formacao || '—')}</dd></div></dl>
        <p class="am-lug">${L.ic('mapa')}<span>${esc(o.e.local || '—')}${o.e.cidade ? ', ' + esc(o.e.cidade) : ''}</span></p>
        ${o.instrumentos ? `<p class="am-ins"><small>Instrumentos esperados</small>${esc(o.instrumentos)}</p>` : ''}${o.feito ? '<p class="am-nota">A data deste evento já passou. Hoje o portal ainda permite responder.</p>' : ''}
        <div class="am-resp"><button type="button" class="am-b1" data-a="am-resp" data-r="aceitar" data-id="${o.id}">${L.ic('ok')}Aceitar</button><button type="button" class="am-b3" data-a="am-resp" data-r="recusar" data-id="${o.id}">Recusar</button></div></div></article>`).join('')
        : `<div class="am-vz"><span class="am-env am-env-v" aria-hidden="true"><b class="am-h">H</b></span><p><b>Nenhuma solicitação pendente</b></p><p>Quando você receber novos convites de escala, eles aparecem aqui.</p></div>`}</div>`;
  };
  function responde(L, a) {
    const id = a.dataset.id; const ok = a.dataset.r === 'aceitar'; const card = a.closest('.am-conv');
    const fim = () => { L.C.responder(id, ok ? 'accept' : 'decline'); L.atualiza(); if (ok) { L.irAba('escalas'); const o = L.op(L.C.ev(id)); const ym = `${o.d.getFullYear()}-${String(o.d.getMonth() + 1).padStart(2, '0')}`; if (ym === L.M.agenda().ym) setTimeout(() => vaiDia(L, o.dia), 450); } };
    if (L.reduz() || !card || !card.animate) return fim();
    card.querySelectorAll('button').forEach((b) => (b.disabled = true)); card.dataset.r = ok ? 'sim' : 'nao'; if (navigator.vibrate) navigator.vibrate(ok ? 18 : 8); const chip = card.querySelector('.sit[data-c=convite]'); if (chip && ok) { chip.dataset.c = 'minha'; chip.innerHTML = L.ic('ok') + 'Aceito'; }
    if (!ok) { card.animate([{ transform: 'none', opacity: 1 }, { transform: 'perspective(800px) rotateX(-14deg) translateY(14px) scale(.96)', opacity: 0 }], { duration: 420, easing: 'cubic-bezier(.4,0,.6,1)', fill: 'forwards' }).finished.then(fim); return; }
    const alvo = L.$('.am-nav [data-t="escalas"]'); const r = card.getBoundingClientRect(); const t = alvo ? alvo.getBoundingClientRect() : r;
    const dx = t.left + t.width / 2 - (r.left + r.width / 2), dy = t.top + t.height / 2 - (r.top + r.height / 2);
    setTimeout(() => card.animate([{ transform: 'none', opacity: 1 }, { transform: `translate(${dx * .3}px,${dy * .3}px) scale(.7) rotate(-3deg)`, opacity: 1, offset: .45 }, { transform: `translate(${dx}px,${dy}px) scale(.08) rotate(-8deg)`, opacity: .2 }], { duration: 640, easing: 'cubic-bezier(.5,0,.3,1)', fill: 'forwards' }).finished.then(() => { if (alvo && alvo.animate) alvo.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.18)' }, { transform: 'scale(1)' }], { duration: 360 }); fim(); }), 520);
  }

  // ---------- AGENDA · espelho de violino com arco
  const CORDA = { minha: 0, convite: 1, geral: 2, passado: 3 }; const ROT = { minha: 'Minha escala', convite: 'Convite pendente', geral: 'Agenda global', passado: 'Passado ou cancelado' };
  A.cartao = function (L, o) {
    const ex = L.extras(o);
    return `<article class="am-ag" data-c="${o.cor}" data-dia="${o.dia}" id="ag-${o.id}"><button type="button" class="am-ld" data-a="escala" data-id="${o.id}" aria-label="Abrir escala de ${esc(o.e.cliente)}, ${o.sem} ${o.dia} de ${o.mes}"><small>${o.sc}</small><b>${o.dia}</b><small>${o.mc}</small><i aria-hidden="true"></i></button>
      <div class="am-agc"><p class="am-sit">${L.situ(o)}${o.feito && /Conclu/i.test(o.cont) ? '' : L.tempo(o)}</p><h3><button type="button" data-a="escala" data-id="${o.id}">${esc(o.e.cliente)}</button></h3>
      <p class="am-lin">${L.ic('relogio')}<b>${o.hora}</b><span>chegada ${o.cheg}</span></p><p class="am-lin">${L.ic('mapa')}<span>${esc(o.e.local || '—')}</span></p>
      <p class="am-lin">${L.ic('gente')}<span>${esc(o.formacao || '—')}${o.instrumentos ? ' · ' + esc(o.instrumentos) : ''}</span></p>
      ${ex.length ? `<p class="am-ex">${ex.map((x) => `<span>${esc(x)}</span>`).join('')}</p>` : ''}
      ${o.tr || o.nota ? `<div class="am-mini">${o.tr ? `<button type="button" data-a="traje" data-id="${o.id}">${L.amostras(o)}<span>${esc(o.tr.p.nome)}</span></button>` : ''}${o.nota ? `<button type="button" data-a="nota" data-id="${o.id}">${L.ic('texto')}<span>Nota da banda</span></button>` : ''}</div>` : ''}
      <div class="am-ic">${L.atalhos(o).map((x) => `<button type="button" data-a="${x.a}" data-id="${o.id}">${L.ic(x.i)}<span>${x.r === 'Harmonics Live' ? 'Live' : /repert/i.test(x.r) ? 'Repertório' : x.r}</span></button>`).join('')}</div></div></article>`;
  };
  A.escalas = function (L, M) {
    const [y, m] = M.ym.split('-').map(Number); const nd = new Date(y, m, 0).getDate(); const hj = L.C.agora(); const ehMes = hj.getFullYear() === y && hj.getMonth() + 1 === m;
    const porDia = {}; M.l.forEach((o) => { (porDia[o.dia] = porDia[o.dia] || []).push(o); });
    const cordas = [0, 1, 2, 3].filter((k) => k !== 2 || L.C.gestor());
    const ini = (L.S().amAg || {})[M.ym] || (ehMes ? hj.getDate() : (M.l[0] ? M.l[0].dia : 1));
    return `<div class="am-pad">${cab(L, 'Agenda', 'Agenda', `${M.ind.eventos} evento${M.ind.eventos === 1 ? '' : 's'} em ${esc(M.rot)}`)}${L.mesNav('ag', M.rot, 'am-mes')}</div>
      <div class="am-violino" style="--dia:${((ini - 1) / Math.max(1, nd - 1)).toFixed(3)}" aria-hidden="true"><img src="/membro/cortejo/obj/violino.webp" alt="" decoding="async"><span class="am-brilho"></span><img class="am-arco2" src="/membro/cortejo/obj/arco.webp" alt="" decoding="async"><b class="am-vdia">${ini}</b></div>
      <section class="am-braco" aria-label="Dias de ${esc(M.rot)}" data-ini="${ini}"><div class="am-esp" style="--nd:${nd}"><span class="am-cordas" aria-hidden="true">${cordas.map((k) => `<i data-k="${k}"></i>`).join('')}</span>
        ${Array.from({ length: nd }, (_, i) => { const d = i + 1; const l = porDia[d] || []; const w = new Date(y, m - 1, d).getDay(); return `<button type="button" class="am-tr" data-a="am-tr" data-d="${d}" data-tem="${l.length ? 1 : ''}" data-hoje="${ehMes && d === hj.getDate() ? 1 : ''}" aria-label="${d} de ${M.mesN}${ehMes && d === hj.getDate() ? ', hoje' : ''}: ${l.length ? l.map((o) => ROT[o.cor] || o.selo).join(', ') : 'sem eventos'}"><small>${'DSTQQSS'[w]}</small><b>${d}</b>${l.map((o) => `<em data-c="${o.cor}" style="--k:${cordas.indexOf(CORDA[o.cor] != null ? CORDA[o.cor] : 3)}"></em>`).join('')}</button>`; }).join('')}
        <span class="am-arco" aria-hidden="true"><i></i></span></div></section>
      <div class="am-pad"><ul class="am-leg" aria-label="Legenda">${cordas.map((k) => { const c = Object.keys(CORDA).find((x) => CORDA[x] === k); return `<li data-c="${c}"><i aria-hidden="true"></i>${ROT[c]}</li>`; }).join('')}</ul>
        <dl class="am-cont"><div><dt>Hoje</dt><dd>${M.ind.hoje}</dd></div><div><dt>Próximos</dt><dd>${M.ind.prox}</dd></div><div><dt>Concluídos</dt><dd>${M.ind.fim}</dd></div></dl>
        ${M.grupos.length ? M.grupos.map((g) => `<section class="am-gr" data-g="${g.k}"><h2 class="am-h2">${g.k === 'hoje' ? 'Hoje e em andamento' : g.rot}</h2>${g.l.map((o) => this.cartao(L, o)).join('')}</section>`).join('') : `<p class="am-vazio">Nenhuma escala em ${esc(M.rot)}.</p>`}</div>`;
  };
  function arco(L, s, d, suave) {
    const br = L.$('.am-braco', s); if (!br) return; const tr = L.$(`.am-tr[data-d="${d}"]`, br); if (!tr) return; const esp = L.$('.am-esp', br); const ar = L.$('.am-arco', br);
    const vi = L.$('.am-violino', s); if (vi) { const nd = L.$$('.am-tr', br).length; vi.style.setProperty('--dia', ((d - 1) / Math.max(1, nd - 1)).toFixed(3)); L.$('.am-vdia', vi).textContent = d; if (suave && !L.reduz()) { const b = L.$('.am-brilho', vi); b.classList.remove('on'); void b.offsetWidth; b.classList.add('on'); } }
    L.$$('.am-tr', br).forEach((b) => b.setAttribute('aria-pressed', b === tr)); const x = tr.offsetLeft + tr.offsetWidth / 2; ar.style.transform = `translateX(${x}px)`;
    const alvo = Math.max(0, x - br.clientWidth / 2); br.scrollTo({ left: alvo, behavior: suave && !L.reduz() ? 'smooth' : 'auto' });
    if (tr.dataset.tem && suave && !L.reduz()) L.$$('.am-cordas i', br).forEach((c, k) => { if (L.$(`em[style*="--k:${k}"]`, tr)) { c.classList.remove('vib'); void c.offsetWidth; c.classList.add('vib'); } });
    const st = Object.assign({}, L.S().amAg); st[L.M.agenda().ym] = d; L.C.set({ amAg: st });
  }
  function ligaAgenda(L, s) {
    const br = L.$('.am-braco', s); if (!br) return; const ro = new ResizeObserver(() => { if (br.clientWidth) { arco(L, s, +br.dataset.ini, false); ro.disconnect(); } }); ro.observe(br); let trava = 0, r = 0;
    s.addEventListener('scroll', () => { if (trava || r) return; r = requestAnimationFrame(() => { r = 0; const topo = s.getBoundingClientRect().top + 190; const cs = L.$$('.am-ag', s); let d = null; for (const c of cs) { const b = c.getBoundingClientRect(); if (b.bottom > topo) { d = +c.dataset.dia; break; } } if (d && L.$('.am-arco', br).dataset.d != d) { L.$('.am-arco', br).dataset.d = d; arco(L, s, d, false); } }); }, { passive: true });
    A._trava = (v) => { trava = v; };
  }
  function vaiDia(L, d) {
    const s = L.$('.aba[data-aba="escalas"]'); arco(L, s, d, true); const cs = L.$$('.am-ag', s); const c = cs.find((x) => +x.dataset.dia === d) || cs.filter((x) => +x.dataset.dia > d).sort((a, b) => a.dataset.dia - b.dataset.dia)[0] || null;
    A._trava && A._trava(1); const vai = () => { if (c) { s.scrollTo({ top: c.offsetTop - 200, behavior: L.reduz() ? 'auto' : 'smooth' }); c.classList.remove('am-real'); void c.offsetWidth; c.classList.add('am-real'); clearTimeout(c.tr); c.tr = setTimeout(() => c.classList.remove('am-real'), 2200); } setTimeout(() => A._trava && A._trava(0), 700); };
    // o arco desliza primeiro, à vista; só depois a lista vai até o cartão do dia
    const vi = L.$('.am-violino', s); const visivel = vi && vi.getBoundingClientRect().bottom > s.getBoundingClientRect().top + 60; if (L.reduz() || !visivel) vai(); else setTimeout(vai, 750);
    const l = L.M.agenda().l.filter((o) => o.dia === d); if (!l.length) L.aviso(`${d}: nenhum evento seu neste dia.`);
  }

  // ---------- REPERTÓRIOS · vinil
  A.repertorios = function (L, M) {
    const prox = Math.max(0, M.l.findIndex((x) => !x.feito)); const st0 = (L.S().amRp || {})[M.ym]; const k = Math.min(st0 != null ? st0 : prox, Math.max(0, M.l.length - 1)); const o = M.l[k];
    return `<div class="am-pad">${cab(L, 'Repertórios', 'Repertórios', 'Estudo e referências de cada evento')}${L.mesNav('rp', M.rot, 'am-mes')}<dl class="am-cont"><div><dt>Eventos</dt><dd>${M.ind.eventos}</dd></div><div><dt>Disponíveis</dt><dd>${M.ind.disp}</dd></div><div><dt>Pendentes</dt><dd>${M.ind.pend}</dd></div></dl></div>
      ${M.l.length ? `<section class="am-discos" aria-label="Repertórios de ${esc(M.rot)}" data-k="${k}">${M.l.map((x, i) => { const p = x.pg.total ? x.pg.feitas / x.pg.total : 0; return `<button type="button" class="am-lp" data-a="am-lp" data-i="${i}" aria-pressed="${i === k}" aria-label="${esc(x.e.cliente)}, ${dd(x)}: ${x.disp ? x.pg.feitas + ' de ' + x.pg.total + ' estudadas' : 'repertório não enviado'}">
        <span class="am-vin" style="--p:${p}" aria-hidden="true"><i class="am-sulco"></i><i class="am-rot"><b>${x.disp ? `${x.pg.feitas}/${x.pg.total}` : '—'}</b><small>${x.disp ? 'estudadas' : 'sem repertório'}</small></i></span><span class="am-agulha" aria-hidden="true"></span>
        <span class="am-capa" aria-hidden="true" style="--h:${(i * 23) % 70 - 30}deg"><i class="am-arte"></i><small>${x.sc} · ${dd(x)}</small><b>${esc(x.e.cliente)}</b><em>${x.disp ? `${x.pg.feitas}/${x.pg.total} estudadas` : 'Não enviado'}</em></span></button>`; }).join('')}</section>
      <div class="am-pad" aria-live="polite">${faixas(L, o)}</div>` : `<div class="am-pad"><div class="am-vz"><p><b>Nenhum repertório neste mês</b></p><p>Use as setas para navegar entre os meses e encontrar outros eventos.</p></div></div>`}`;
  };
  function faixas(L, o) {
    if (!o) return ''; if (!o.disp) return `<section class="am-fx"><h2 class="am-h2">${esc(o.e.cliente)}</h2><p class="am-vazio">O cliente ainda não enviou o repertório deste evento.</p><button type="button" class="am-b3 am-w" data-a="escala" data-id="${o.id}">${L.ic('gente')}Ver escala</button></section>`;
    let n = 0; const tocando = L.S().amRef;
    return `<section class="am-fx"><div class="am-fxh"><h2 class="am-h2">${esc(o.e.cliente)}</h2><span class="am-anel am-anel-s" style="--p:${o.pg.feitas / o.pg.total}" aria-hidden="true"></span><p><b>${o.pg.feitas} de ${o.pg.total}</b> estudadas · ${o.sem}, ${o.dia} de ${o.mes}</p></div>
      ${(o.e.repertorio || []).map((sx) => `<h3 class="am-sx">${esc(sx.nome)}${sx.estilo ? `<small>${esc(sx.estilo)}</small>` : ''}</h3><ol class="am-mus" start="${n + 1}">${sx.ids.map((m) => { const x = L.C.mus(m); const ok = L.C.estudada(o.id, m); n++; return `<li data-ok="${ok}"><span class="am-n">${String(n).padStart(2, '0')}</span>
        <button type="button" class="am-mt" data-a="abre-mus" data-id="${o.id}" data-m="${m}" aria-label="Abrir ${esc(x.titulo)} no Live"><b>${esc(x.titulo)}</b><small>${esc(x.artista)} · Tom ${esc(L.C.tom(o.id, m))}${x.quemEntra && x.quemEntra !== '—' ? ' · ' + esc(x.quemEntra) : ''}</small>${x.obsNoiva ? `<em>${L.ic('alerta')}Observação da noiva</em>` : ''}</button>
        <button type="button" class="am-ref" data-a="am-ref" data-id="${o.id}" data-m="${m}" aria-pressed="${!!(tocando && tocando.m === m)}" aria-label="Ouvir referência de ${esc(x.titulo)}">${L.ic(tocando && tocando.m === m ? 'pausa' : 'play')}</button>
        <button type="button" class="am-ck" data-a="estuda" data-id="${o.id}" data-m="${m}" aria-pressed="${ok}" aria-label="${esc(x.titulo)}: ${ok ? 'estudada' : 'marcar como estudada'}">${L.ic('ok')}</button></li>`; }).join('')}</ol>`).join('')}
      <div class="am-ac2"><button type="button" class="am-b1" data-a="live" data-id="${o.id}">${L.ic('live')}Abrir no Harmonics Live</button><button type="button" class="am-b3" data-a="repertorio" data-id="${o.id}">${L.ic('pdf')}Ficha completa e PDF</button></div></section>`;
  }
  function minibar(L) {
    let b = L.$('#am-minibar'); const r = L.S().amRef; if (!r) { if (b) b.remove(); return; } const x = L.C.mus(r.m);
    if (!b) { b = document.createElement('div'); b.id = 'am-minibar'; b.setAttribute('role', 'region'); b.setAttribute('aria-label', 'Referência tocando'); L.$('#app').appendChild(b); }
    b.innerHTML = `<span class="am-mbd" aria-hidden="true"></span><span class="am-mbt"><b>${esc(x.titulo)}</b><small>Referência · ${esc(x.artista)}</small></span><button type="button" data-a="am-ref" data-id="${r.id}" data-m="${r.m}" aria-label="Pausar referência">${L.ic('pausa')}</button><button type="button" data-a="am-ref-x" aria-label="Fechar referência">${L.ic('x')}</button><i class="am-mbp" aria-hidden="true"></i>`;
  }
  function ligaDiscos(L, s) {
    const d = L.$('.am-discos', s); if (!d) return; const centra = () => { const lp = L.$$('.am-lp', d)[+d.dataset.k]; if (lp) d.scrollLeft = lp.offsetLeft - (d.clientWidth - lp.offsetWidth) / 2; };
    let r = 0; const gira = () => { r = 0; if (!d.clientWidth) return; const c = d.scrollLeft + d.clientWidth / 2; L.$$('.am-lp', d).forEach((b) => { const m = b.offsetLeft + b.offsetWidth / 2; const t = Math.max(-1, Math.min(1, (m - c) / b.offsetWidth)); b.style.setProperty('--t', t.toFixed(3)); b.style.setProperty('--g', (d.scrollLeft * .5).toFixed(1) + 'deg'); }); };
    const ro = new ResizeObserver(() => { if (d.clientWidth) { centra(); gira(); ro.disconnect(); } }); ro.observe(d); d.addEventListener('scroll', () => { if (!r && !L.reduz()) r = requestAnimationFrame(gira); clearTimeout(d.fim); d.fim = setTimeout(() => { const c = d.scrollLeft + d.clientWidth / 2; let best = 0, bd = 1e9; L.$$('.am-lp', d).forEach((b, i) => { const dx = Math.abs(b.offsetLeft + b.offsetWidth / 2 - c); if (dx < bd) { bd = dx; best = i; } }); if (best !== +d.dataset.k) escolheLp(L, best, false); }, 140); }, { passive: true });
  }
  function escolheLp(L, i, rola) {
    const M = L.M.repertorios(); const st = Object.assign({}, L.S().amRp); st[M.ym] = i; L.C.set({ amRp: st }); const s = L.$('.aba[data-aba="repertorios"]'); const d = L.$('.am-discos', s); d.dataset.k = i;
    L.$$('.am-lp', d).forEach((b, j) => b.setAttribute('aria-pressed', j === i)); const lp = L.$$('.am-lp', d)[i]; if (rola && lp) d.scrollTo({ left: lp.offsetLeft - (d.clientWidth - lp.offsetWidth) / 2, behavior: L.reduz() ? 'auto' : 'smooth' });
    const p = d.nextElementSibling; p.innerHTML = faixas(L, M.l[i]);
  }

  // ---------- PERFIL · teclado da trajetória + preferências
  const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
  A.perfil = function (L, M) {
    const m = M.m; const mx = Math.max(...M.traj, 1); const sel = L.S().amTec != null ? L.S().amTec : L.C.agora().getMonth(); const tema = L.S().amTema || 'sistema';
    const hm = M.hist.filter((x) => +x.d.split('/')[1] === sel + 1);
    return `<div class="am-pad">${A.topo(L, 'Perfil')}<section class="am-id"><span class="am-av2" aria-hidden="true">${m.iniciais}</span><div><h1>${esc(m.nome)}</h1><p>${esc(m.funcao)} · Equipe Harmonics desde ${m.desde}</p></div></section>
      <dl class="am-cont"><div><dt>Anteriores</dt><dd>${M.ind.ant}</dd></div><div><dt>Próximos</dt><dd>${M.ind.prox}</dd></div><div><dt>Para estudar</dt><dd>${M.ind.estudar}</dd></div></dl>
      <section class="am-sec"><h2 class="am-h2">Minha trajetória em ${M.ano}</h2>${[0, 6].map((o) => `<div class="am-tec" role="group" aria-label="Eventos de ${MESES[o]} a ${MESES[o + 5]}">${M.traj.slice(o, o + 6).map((v, j) => { const i = o + j; return `<button type="button" data-a="am-tec" data-i="${i}" aria-pressed="${i === sel}" style="--v:${v / mx}" aria-label="${MESES[i]}: ${v} evento${v === 1 ? '' : 's'}"><i aria-hidden="true"></i><b>${v}</b><small>${MESES[i]}</small></button>`; }).join('')}<span class="am-pretas" aria-hidden="true">${[0, 1, 3, 4].map((k) => `<i style="--i:${k}"></i>`).join('')}</span></div>`).join('')}
        <p class="am-tecr" aria-live="polite"><b>${MESES[sel]}: ${M.traj[sel]} evento${M.traj[sel] === 1 ? '' : 's'}</b>${hm.length ? ' · ' + hm.map((x) => `${x.d} ${esc(x.n)}`).join(' · ') : ''}</p><p class="am-nota">Escalas confirmadas em datas anteriores; não comprova presença.</p></section>
      <section class="am-sec"><h2 class="am-h2">Preferências</h2><div class="am-seg" role="radiogroup" aria-label="Tema">${[['sistema', 'Sistema'], ['escuro', 'Escuro'], ['claro', 'Claro']].map(([k, r]) => `<button type="button" role="radio" data-a="am-tema" data-k="${k}" aria-checked="${tema === k}">${r}</button>`).join('')}</div>
        <p class="am-nota">Movimento: segue o ajuste "Reduzir movimento" do iPhone. Notificações e contato: como hoje no portal.</p></section>
      <section class="am-sec am-det"><details><summary>Histórico de participações</summary><ul class="am-hist">${M.hist.map((x) => `<li><b>${x.d}</b>${esc(x.n)}</li>`).join('')}</ul></details>
      <details><summary>Dados pessoais</summary><dl class="am-dl"><div><dt>Nome</dt><dd>${esc(m.nome)}</dd></div><div><dt>E-mail</dt><dd>${esc(m.email)}</dd></div><div><dt>WhatsApp</dt><dd>${esc(m.whats)}</dd></div><div><dt>Função</dt><dd>${esc(m.funcao)}</dd></div></dl><p class="am-nota">Informações sincronizadas com o cadastro central.</p></details>
      <details><summary>Minha disponibilidade</summary>${M.bloq.length ? `<ul class="am-hist">${M.bloq.map(([a, z], i) => `<li><b>${a.split('-').reverse().join('/')}${z ? ' a ' + z.split('-').reverse().join('/') : ''}</b><button type="button" class="am-b3" data-a="bloq-sai" data-i="${i}">Liberar</button></li>`).join('')}</ul>` : '<p class="am-nota">Nenhuma data bloqueada.</p>'}<button type="button" class="am-b3 am-w" data-a="bloq-add">Bloquear data/período</button></details>
      <button type="button" class="am-sair" data-a="sair">${L.ic('sair')}Sair da conta</button></section></div>`;
  };
  const temaAplica = (L) => { const t = L.S().amTema || 'sistema'; const r = t === 'sistema' ? (matchMedia('(prefers-color-scheme: light)').matches ? 'claro' : 'escuro') : t; const app = L.$('#app'); if (app) app.dataset.tema = r; document.documentElement.style.background = r === 'claro' ? '#F6F2FB' : '#100B1B'; const mt = L.$('meta[name=theme-color]'); if (mt) mt.content = r === 'claro' ? '#F6F2FB' : '#100B1B'; };

  // ---------- ESCALA · formação em perspectiva (folha)
  function escala(L, id, cg) {
    const o = L.op(L.C.ev(id)); const eq = o.eq; const n = eq.length; const busca = !cg && window.__AM_ACOES && window.__AM_ACOES.equipe; const E = cg || (busca ? { lendo: 1 } : {}); const antes = JSON.stringify(eq);
    const html = `<p class="f-sub">${esc(o.e.cliente)} · ${o.sem}, ${o.dia} de ${o.mes}, ${o.hora} · ${esc(o.formacao || '')}</p>
      ${n ? `<div class="am-palco" aria-hidden="true"><span class="am-chao"></span>${eq.map((x, i) => { const t = n === 1 ? 0 : i / (n - 1) - .5; return `<span class="am-mus-p" style="--x:${(50 + t * 78).toFixed(1)}%;--y:${(14 + (1 - 4 * t * t) * 66).toFixed(0)}px;--s:${(1 - (1 - 4 * t * t) * .16).toFixed(2)};--i:${i}" data-st="${x.st}">${L.ic(L.instr(x.funcao))}<small>${esc(x.nome.split(' ')[0])}</small></span>`; }).join('')}</div>
      <ul class="f-eq">${eq.map((x, i) => `<li>${L.ic(L.instr(x.funcao))}<span><b>${esc(x.nome)}${x.nome === L.C.D.membro.nome ? ' (você)' : ''}</b><small>${esc([x.funcao, x.tel].filter(Boolean).join(' · '))}</small></span><em data-st="${x.st}">${{ confirmado: 'Confirmado', recusado: 'Recusado', reserva: 'Reserva' }[x.st] || 'Pendente'}</em><a class="f-wa" href="#" data-a="wa" data-tel="${esc(x.tel)}" data-id="${o.id}" data-i="${i}" aria-label="Abrir WhatsApp de ${esc(x.nome)}">${L.ic('fone')}</a></li>`).join('')}</ul>`
      : E.lendo ? '<p role="status">Buscando a equipe…</p>' : E.erro ? `<p role="alert"><b>${esc(E.erro)}</b></p><button type="button" class="bt-l f-w" data-a="escala" data-id="${o.id}">Tentar de novo</button>` : '<p><b>Sem escala montada até o momento.</b> A escala deste evento ainda não foi definida pela administração.</p>'}${L.C.montaEscala() && !(!n && (E.lendo || E.erro)) ? `<button type="button" class="bt-l f-w" data-a="gerir-escala" data-id="${o.id}">${L.ic('gente')}${n ? 'Editar' : 'Montar'}</button>` : ''}`; const F = L.$('.folha.am-folha');
    if (cg && F) { [...F.children].slice(1).forEach((x) => x.remove()); F.insertAdjacentHTML('beforeend', html); } else { L.folha('Escala', html, 'am-folha'); L.$('.folha.am-folha').dataset.ev = id; }
    if (busca) window.__AM_ACOES.equipe(id).then((r) => { const f = L.$('.folha.am-folha'); if (f && f.dataset.ev === id && (!n || r.erro || JSON.stringify(L.op(L.C.ev(id)).eq) !== antes)) { if (!r.erro || !L.op(L.C.ev(id)).eq.length) escala(L, id, r); else L.aviso(r.erro); } });
  }

  // ---------- LIVE · sóbrio para o palco (sem efeito durante a letra)
  A.live = function (L) {
    const x = L.lv(); const pc = (x.m + 1) / x.l.length;
    return `<div class="am-live" role="region" aria-label="Harmonics Live"><header><button type="button" class="am-volta" data-a="sai-live" aria-label="Voltar">${L.ic('volta')}</button><p><small>Harmonics Live · ${esc(x.e.cliente)}</small><b>${esc(x.mus.titulo)}</b><small>${esc(x.sec)} · ${x.m + 1}/${x.l.length} · Tom ${esc(x.tom)}</small></p></header>
      <div class="am-lvp" role="progressbar" aria-label="Posição no roteiro" aria-valuemin="1" aria-valuemax="${x.l.length}" aria-valuenow="${x.m + 1}"><i style="width:${pc * 100}%"></i></div><h1 class="so">Harmonics Live de ${esc(x.e.cliente)}</h1>
      ${x.mus.obsNoiva ? `<details class="am-nv" open><summary>${L.ic('alerta')}Observação da noiva</summary><p>${esc(x.mus.obsNoiva)}</p></details>` : ''}${x.mus.quemEntra && x.mus.quemEntra !== '—' ? `<p class="am-qe">Entra: <b>${esc(x.mus.quemEntra)}</b></p>` : ''}
      <div class="letra am-let" tabindex="0" role="region" aria-label="Letra">${L.linhasLetra(x)}</div>
      <footer><button type="button" data-a="lv-mus" data-n="-1" aria-label="Música anterior" ${x.m ? '' : 'disabled'}>${L.ic('ant')}</button><button type="button" data-a="lv-mus" data-n="0" aria-label="Voltar à primeira música" ${x.m ? '' : 'disabled'}>${L.ic('volta')}</button><button type="button" class="am-pl" data-a="lv-on" aria-label="${x.on ? 'Pausar a letra' : 'Seguir a letra'}">${L.ic(x.on ? 'pausa' : 'play')}</button><button type="button" data-a="lv-mus" data-n="1" aria-label="Próxima música" ${x.prox ? '' : 'disabled'}>${L.ic('prox')}</button><p>${x.prox ? 'Próxima<b>' + esc(x.prox.titulo) + '</b>' : 'Fim do roteiro'}</p></footer></div>`;
  };

  // ---------- ações e ganchos
  const acao0 = A.acao.bind(A); const depois0 = A.depois.bind(A); const nav0 = A.nav;
  A.nav = (L, t) => { temaAplica(L); setTimeout(() => minibar(L)); return nav0(L, t); };
  A.acao = (k, a, L) => {
    if (acao0(k, a, L)) return true;
    if (k === 'am-resp') { responde(L, a); return true; }
    if (k === 'am-tr') { vaiDia(L, +a.dataset.d); return true; }
    if (k === 'am-lp') { escolheLp(L, +a.dataset.i, true); return true; }
    if (k === 'am-ref') { const r = L.S().amRef; L.C.set({ amRef: r && r.m === a.dataset.m ? null : { id: a.dataset.id, m: a.dataset.m } }); minibar(L); const s = L.$('.aba[data-aba="repertorios"]'); L.$$('.am-ref', s).forEach((b) => { const on = L.S().amRef && L.S().amRef.m === b.dataset.m; b.setAttribute('aria-pressed', !!on); b.innerHTML = L.ic(on ? 'pausa' : 'play'); }); return true; }
    if (k === 'am-ref-x') { L.C.set({ amRef: null }); minibar(L); L.render('repertorios'); return true; }
    if (k === 'am-tec') { L.C.set({ amTec: +a.dataset.i }); const s = L.$('.aba[data-aba="perfil"]'); const top = s.scrollTop; L.render('perfil'); s.scrollTop = top; const b = L.$(`.am-tec [data-i="${a.dataset.i}"]`, s); b && b.focus({ preventScroll: true }); return true; }
    if (k === 'am-tema') { L.C.set({ amTema: a.dataset.k }); temaAplica(L); const s = L.$('.aba[data-aba="perfil"]'); const top = s.scrollTop; L.render('perfil'); s.scrollTop = top; L.$(`.am-seg [data-k="${a.dataset.k}"]`, s).focus(); return true; }
    if (k === 'escala') { escala(L, a.dataset.id); return true; }
    return false;
  };
  A.depois = (L, t, s) => { depois0(L, t, s); temaAplica(L); if (t === 'escalas') ligaAgenda(L, s); if (t === 'repertorios') ligaDiscos(L, s); };
  matchMedia('(prefers-color-scheme: light)').addEventListener('change', () => { if (window.LAB) temaAplica(LAB.L); });
})();
