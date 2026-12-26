// Laboratório v7: navegação REAL do Portal do Membro (Home · Solicitações · Agenda · Repertórios · Perfil + Live em rota própria).
// Só comportamento, dados e janelas comuns. Cada linguagem desenha a casca e o miolo de cada aba em DIR.<id>.
window.DIR = window.DIR || {};
(function () {
  const C = HXN.create('cortejo'); const S = C.S; const $ = (s, r) => (r || document).querySelector(s); const $$ = (s, r) => [...(r || document).querySelectorAll(s)];
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const I = { seta: 'M9 5l7 7-7 7', volta: 'M15 5l-7 7 7 7', mapa: 'M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.500C5 14.800 12 21 12 21zM12 12a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5z', nota: 'M9 18V5l11-2v13M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0zM20 16a3 3 0 1 1-6 0 3 3 0 0 1 6 0z', gente: 'M9 11a3.500 3.500 0 1 0 0-7 3.500 3.500 0 0 0 0 7zM2.500 20c0-3.500 3-5.500 6.500-5.500s6.500 2 6.500 5.500M16 4.500a3.500 3.500 0 0 1 0 6.500M18 14.800c2.200.700 3.500 2.500 3.500 5.200', cabide: 'M12 8.500V7.500a2 2 0 1 0-2-2M12 8.500L2.500 15.500c-1 .8-.5 2.500 1 2.500h17c1.500 0 2-1.700 1-2.500z', play: 'M7 4.500v15l12-7.500z', pausa: 'M8 5v14M16 5v14', prox: 'M5 5v14l10-7zM19 5v14', ant: 'M19 5v14L9 12zM5 5v14', sino: 'M6 16V11a6 6 0 1 1 12 0v5l1.500 2h-15zM10 20.500h4', cal: 'M4 6.500h16v14H4zM4 11h16M8 3.500v4M16 3.500v4', eu: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4.500 20.500c.5-4 3.500-6 7.500-6s7 2 7.500 6', ok: 'M4.500 12.500l5 5 10-11', relogio: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5.500l3.500 2', x: 'M6 6l12 12M18 6L6 18', voz: 'M12 14.500a3.500 3.500 0 0 0 3.500-3.500V6a3.500 3.500 0 1 0-7 0v5a3.500 3.500 0 0 0 3.500 3.500zM5.500 11a6.500 6.500 0 0 0 13 0M12 17.500V21', cordas: 'M14 3l7 7M17.500 6.500L11 13M12.500 9.500c-2-2-4.500-1-5 1s-3 1.500-4 4 .5 6 3 6 3-2.500 4.500-3 4-1.500 4-4-1-3-2.500-4z', piano: 'M4 5h16v14H4zM9.300 5v9M14.600 5v9M8 14h2.600M13.300 14h2.600', sopro: 'M3.500 18.500l15-15 2 2-15 15zM9 14.500l.6.6M11.800 11.700l.6.6M14.600 8.900l.6.6', bateria: 'M4 10c0-1.700 3.600-3 8-3s8 1.300 8 3v7c0 1.700-3.600 3-8 3s-8-1.300-8-3zM4 10c0 1.700 3.600 3 8 3s8-1.300 8-3M8 7L4 3M16 7l4-4', live: 'M12 14a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM7.800 16.200a6 6 0 0 1 0-8.400M16.200 7.800a6 6 0 0 1 0 8.400M5 19a10 10 0 0 1 0-14M19 5a10 10 0 0 1 0 14', globo: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18', barra: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM6 6l12 12', alerta: 'M12 4L2.500 20h19zM12 10v4.500M12 17.300v.2', mais: 'M12 5v14M5 12h14', menos: 'M5 12h14', okc: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM8 12.300l3 3 5.500-6', texto: 'M5 6h14M5 11h14M5 16h9', grade: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z', casa: 'M4 10.500L12 4l8 6.500V20h-5.500v-6h-5v6H4z', partitura: 'M4 6h16M4 10h16M4 14h16M4 18h16M15 4v12a2 2 0 1 1-2-2', busca: 'M10.500 17a6.500 6.500 0 1 0 0-13 6.500 6.500 0 0 0 0 13zM15.500 15.500L20 20', zap: 'M12.700 3L5 13.500h6L10.300 21 18 10.500h-6z', pdf: 'M7 3h7l5 5v13H7zM14 3v5h5M10 13h6M10 17h4', som: 'M5 9.500h3.500L13 5.500v13l-4.500-4H5zM16.500 9a4 4 0 0 1 0 6', fone: 'M5 4.500h3l1.500 4-2 1.500a11 11 0 0 0 6.500 6.500l1.500-2 4 1.500v3a1.500 1.500 0 0 1-1.500 1.500A16 16 0 0 1 3.500 6 1.500 1.500 0 0 1 5 4.500z', sair: 'M14 4H5v16h9M10 12h11M17 8l4 4-4 4' };
  const ic = (n) => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.800" stroke-linecap="round" stroke-linejoin="round"><path d="${I[n] || I.nota}"/></svg>`;
  const instr = (f) => { const n = C.norm(f); return /flauta|sax|trompete|trombone|clarinet|trompa|oboe/.test(n) ? 'sopro' : /voz|coro|vocal|cant|sopran|tenor|bariton|contralto/.test(n) ? 'voz' : /violao|guitarra|baixo|viol|cello|harpa|cavaqu|bandolim|ukulele/.test(n) ? 'cordas' : /piano|teclad|orgao/.test(n) ? 'piano' : /bateri|percuss|cajon|pandeiro|tambor/.test(n) ? 'bateria' : 'nota'; };
  const FOTO = { e1: ['vinhedo', '50% 70%'], e2: ['capela', '50% 60%'], e3: ['neblina', '40% 80%'], e4: ['salao', '50% 40%'], e5: ['capela', '50% 60%'], e6: ['campo', '30% 60%'], e7: ['lustre', '60% 60%'], e8: ['palco', '60% 50%'], e9: ['casa', '80% 40%'], e10: ['igreja', '50% 60%'], e11: ['nave', '50% 40%'], e12: ['capela', '50% 60%'] };
  const foto = (e) => '/membro/cortejo/fotos/' + (FOTO[e.id] || ['cordas'])[0] + '.jpg'; const foco = (e) => (FOTO[e.id] || [0, '50% 50%'])[1];
  const img = (e, cls) => `<img class="${cls || ''}" src="${foto(e)}" alt="" style="object-position:${foco(e)}" decoding="async">`;
  const U = HX3({ C, S, esc, ic }); const h = U.h;
  const PIC = { minha: 'okc', convite: 'sino', geral: 'globo', recusado: 'barra' };
  // selo de origem com as palavras do portal real (AG-08), em caixa normal
  const SELO = { minha: 'Minha escala · confirmado', convite: 'Meu convite · responder', recusado: 'Meu convite · recusado', geral: 'Agenda global' };
  function op(e) {
    const d = new Date(e.data + 'T00:00'); const t = C.tempo(e); const p = C.part(e); const pg = C.progresso(e); const vivo = ['andamento', 'encerrando'].includes(t.fase); const feito = C.feito(e);
    const dd = C.diasAte(e); const cont = t.fase === 'cancelado' ? 'Cancelado' : vivo ? 'Em andamento' : feito ? 'Concluído' : dd <= 0 ? 'Hoje' : dd === 1 ? 'Amanhã' : `Em ${dd} dias`;
    const ante = e.antessala ? (/^\d/.test(e.antessala) ? e.antessala : 'incluída') : '';
    return { e, id: e.id, nome: e.cliente.split(' ')[0], d, dia: d.getDate(), mes: C.MESES[d.getMonth()], mc: C.MESES[d.getMonth()].slice(0, 3), sem: C.DIAS[d.getDay()], sc: C.DIAS[d.getDay()].slice(0, 3), hora: h(e.hora), t, vivo, feito, p, cont, perto: !feito && dd <= 7, selo: feito && p !== 'convite' ? 'Concluído' : SELO[p], icP: feito && p !== 'convite' ? 'ok' : PIC[p], cor: feito || p === 'recusado' || t.fase === 'cancelado' ? 'passado' : p, formacao: e.formacao || '', instrumentos: e.instrumentos || '', funcao: e.minhaFuncao || '', cheg: h(C.chegada(e)), ante, rec: e.receptivo || '', som: !!e.som, sv: e.servicos || [], nota: e.notaBanda || '', tr: C.traje(e), pg, falta: pg.total - pg.feitas, disp: C.repDisponivel(e), prog: U.programa(vivo || feito ? e : Object.assign({}, e, { inicioReal: null })), eq: e.escala || [], cfg: e.config || {}, casal: e.cliente.split(' & ') };
  }
  // ---- modelos das abas, com as regras atuais
  const ordem = (l) => l.slice().sort((a, b) => (a.data + a.hora).localeCompare(b.data + b.hora));
  const ativoOuProx = () => { const hj = ordem(C.deHoje()).map(op); return hj.find((o) => o.vivo || o.t.fase === 'hoje') || (C.proximos()[0] && op(C.proximos()[0])) || hj[0]; };
  const M = {
    home() {
      const hl = S().hl7 || null; const hj = ordem(C.deHoje()).map(op).filter((o) => o.t.fase !== 'cancelado'); const temHoje = hj.length > 0;
      const evs = temHoje ? hj.sort((a, b) => (b.vivo || b.t.fase === 'hoje') - (a.vivo || a.t.fase === 'hoje')) : (C.proximos()[0] ? [op(C.proximos()[0])] : []);
      const est = C.paraEstudar().map(op); const auto = C.autorizados();
      let lista = null; if (hl) { const L0 = { busca: () => C.busca(hl.q).map(op), mes: () => ordem(C.esteMes()).map(op), estudar: () => est, alerta: () => ((C.alertas().find((a) => a.id === hl.id) || {}).lista || []).map(op) }[hl.tipo]; lista = { tit: { busca: 'Resultados', mes: 'Eventos do mês', estudar: 'Para estudar', alerta: (C.alertas().find((a) => a.id === hl.id) || {}).rotulo }[hl.tipo], q: hl.q || '', l: L0 ? L0() : [] }; }
      return { data: C.dataLonga(C.agora()), saud: C.saudacao(), nome: C.D.membro.primeiro, ind: { convites: C.convitesPendentes().length, mes: C.esteMes().length, estudar: est.length }, tit: temHoje ? 'Agenda de hoje' : 'Próximo evento', evs, semana: C.semana().map((s) => Object.assign(s, { qtd: auto.filter((e) => e.data === s.iso).length })), prep: est[0], alertas: C.alertas(), lista, q: hl && hl.tipo === 'busca' ? hl.q : '' };
    },
    agenda() {
      const ym = (S().ym7 || {}).ag || C.ymAtual(); const l = C.doMes(C.agenda(), ym).map(op); const g = { hoje: [], prox: [], fim: [] };
      l.forEach((o) => { if (o.t.fase === 'cancelado' || o.feito) g.fim.push(o); else if (o.vivo || C.diasAte(o.e) <= 0) g.hoje.push(o); else g.prox.push(o); });
      const [y, m] = ym.split('-').map(Number);
      return { ym, rot: C.MESES[m - 1] + ' ' + y, mesN: C.MESES[m - 1], ano: y, ind: { eventos: l.length, hoje: g.hoje.length, prox: g.prox.length, fim: g.fim.length }, grupos: [['hoje', 'Hoje', g.hoje], ['prox', 'Próximos', g.prox], ['fim', 'Concluídos', g.fim]].filter((x) => x[2].length).map(([k, r, l2]) => ({ k, rot: r, l: l2 })), l };
    },
    pendentes() { return ordem(C.convitesPendentes()).map((e) => Object.assign(op(e), { enviado: e.enviado ? e.enviado.split('-').reverse().join('/') : '—' })); },
    repertorios() { const ym = (S().ym7 || {}).rp || C.ymAtual(); const l = C.doMes(C.autorizados(), ym).map(op); const [y, m] = ym.split('-').map(Number); return { ym, rot: C.MESES[m - 1] + ' ' + y, mesN: C.MESES[m - 1], ano: y, ind: { eventos: l.length, disp: l.filter((o) => o.disp).length, pend: l.filter((o) => !o.disp).length }, l }; },
    perfil() { const m = C.D.membro; const bl = S().bloq7 || C.D.bloqueios; return { m, ind: { ant: C.D.historico.length, prox: C.proximos().filter((e) => C.part(e) === 'minha').length, estudar: C.paraEstudar().length }, traj: C.D.trajetoria, hist: C.D.historico.map(([d, n]) => ({ d: d.split('-').reverse().join('/'), n })), bloq: bl, ano: C.agora().getFullYear() }; }
  };
  const ABAS = [['home', 'Home', 'casa'], ['pendentes', 'Solicitações', 'sino'], ['escalas', 'Agenda', 'cal'], ['repertorios', 'Repertórios', 'partitura'], ['perfil', 'Perfil', 'eu']];
  // ---- peças pequenas comuns (texto e semântica; o visual é da linguagem)
  const situ = (o) => `<span class="sit" data-c="${o.cor}">${ic(o.icP)}${o.selo}</span>`;
  const tempo = (o) => `<span class="sit" data-c="${o.vivo ? 'agora' : 'tempo'}">${ic(o.vivo ? 'live' : o.t.fase === 'cancelado' ? 'x' : o.feito ? 'ok' : 'relogio')}${esc(o.cont)}</span>`;
  const amostras = (o) => o.tr ? `<span class="amo" aria-hidden="true">${o.tr.p.cores.map((c) => `<i style="background:${c[1]}"></i>`).join('')}</span>` : '';
  const extras = (o) => [o.ante ? 'Antessala ' + o.ante : '', o.rec ? 'Receptivo ' + o.rec : '', o.som ? 'Com sonorização' : ''].filter(Boolean);
  const notas = (o) => [['Geral', o.cfg.gerais], ['Antessala', o.cfg.antessala], ['Saída', o.cfg.saida]].filter((x) => x[1]);
  const noiva = (o) => C.comNoiva(o.e).map((x) => C.mus(x.id));
  const mesNav = (k, rot, cls) => `<div class="${cls}" role="group" aria-label="Mês"><button type="button" data-a="mes" data-k="${k}" data-n="-1" aria-label="Mês anterior">${ic('volta')}</button><b aria-live="polite">${esc(rot)}</b><button type="button" data-a="mes" data-k="${k}" data-n="1" aria-label="Próximo mês">${ic('seta')}</button></div>`;
  const busca = (M0, cls) => `<form class="${cls}" role="search" data-a-sub="busca"><label class="so" for="q7">Buscar evento por data, nome ou local</label>${ic('busca')}<input id="q7" type="search" enterkeyhint="search" placeholder="Buscar por data, nome ou local..." value="${esc(M0.q)}" autocomplete="off"><button type="submit" class="so">Buscar</button><label class="bq-dt" aria-label="Escolher data do evento">${ic('cal')}<input type="date" data-a-in="data"></label></form>`;
  // atalhos reais do cartão (Home e Agenda); cada linguagem decide a forma
  const atalhos = (o, home) => [[o.disp ? 'Estudar repertório' : 'Ver repertório', 'nota', 'repertorio'], ['Escala', 'gente', 'escala'], [home ? 'Rota' : 'Maps', 'mapa', 'rota'], ['Harmonics Live', 'live', 'live']].map(([r, i, a]) => ({ r, i, a, id: o.id }));
  const lista = (M0, cls, linha) => `<section class="${cls}"><header><h2>${esc(M0.lista.tit)}</h2><span>${M0.lista.l.length} evento${M0.lista.l.length === 1 ? '' : 's'}</span><button type="button" data-a="hl-sai" class="bt-l">Voltar ao início</button></header>${M0.lista.l.length ? `<ol>${M0.lista.l.map((o) => `<li>${linha(o)}</li>`).join('')}</ol>` : '<p class="vazio">Nenhum evento encontrado.</p>'}</section>`;
  // ---- letra do Live (como na v6)
  const versos = (mid) => { const m = C.mus(mid); const l = []; (m.letra || []).forEach(([sec, t]) => t.split('\n').forEach((x, i) => l.push({ t: x, sec: i ? '' : sec }))); return l.length ? l : [{ t: '(sem letra)', sec: '' }]; };
  const fila = (e) => { const l = C.ordemLive(e); return l.length ? l : ['s1', 's3']; };
  const liveId = () => (S().live7 || {})[S().d7] || null;
  const lv = () => { const e = C.ev(liveId()) || ativoOuProx().e; const l = fila(e); const s = S().lv6 && S().lv6.id === e.id ? S().lv6 : { id: e.id, m: 0, v: 0, on: true }; const m = Math.min(s.m, l.length - 1); const mid = l[m]; const vs = versos(mid); return { e, o: op(e), l, m, v: Math.min(s.v, vs.length - 1), on: s.on, mid, mus: C.mus(mid), tom: C.tom(e.id, mid), vs, prox: l[m + 1] && C.mus(l[m + 1]), sec: (musSec(e)[mid] || '') }; };
  const musSec = (e) => { const r = {}; C.musicasDe(e).forEach((x) => { r[x.id] = x.secao; }); return r; };
  const setLv = (p) => { const x = lv(); C.set({ lv6: Object.assign({ id: x.e.id, m: x.m, v: x.v, on: x.on }, p) }); };
  const linhasLetra = (x) => x.vs.map((l, i) => `${l.sec ? `<span class="sec">${esc(l.sec)}</span>` : ''}<button type="button" class="vs" data-a="verso" data-v="${i}" data-e="${i === x.v ? 'on' : i < x.v ? 'foi' : ''}" aria-current="${i === x.v}">${esc(l.t)}</button>`).join('');
  // ---- casca: abas montadas na 1ª visita e depois só ocultas (SH-12)
  const app = $('#app'); const reduz = () => matchMedia('(prefers-reduced-motion:reduce)').matches;
  const D0 = () => DIR[S().d7]; const aba = () => (S().t7 || {})[S().d7] || 'home';
  const sujo = new Set(); let primeira = true; const fonte = {}; const sinc = new Set();
  function render(t) { const s = $(`.aba[data-aba="${t}"]`, app); if (!s) return; const html = D0()[t](L, M[t === 'escalas' ? 'agenda' : t]());
    // (porte) sincronização de dados: aba com o mesmo HTML não é tocada; na Home a cena fica montada (DIR.mantem)
    if (sinc.delete(t) && s.dataset.on && (fonte[t] === html || (D0().mantem && D0().mantem(L, t, s, fonte[t], html)))) { fonte[t] = html; sujo.delete(t); return; }
    const top = s.scrollTop; s.innerHTML = html; fonte[t] = html; s.dataset.on = '1'; s.scrollTop = top; sujo.delete(t); D0().depois && D0().depois(L, t, s); }
  function casca() {
    const d = S().d7; const D = DIR[d]; clearInterval(casca.t);
    if (!D) { document.body.dataset.dir = 'capa'; app.className = 'capa'; app.innerHTML = capa(); return; }
    document.body.dataset.dir = d; app.className = 'app ' + d; const t = aba();
    app.innerHTML = `${D.fundo ? D.fundo(L) : ''}<main class="abas">${ABAS.map(([k, r]) => `<section class="aba rola" data-aba="${k}" aria-label="${r}" ${k === t ? '' : 'hidden'}></section>`).join('')}</main>${D.nav(L, t)}<div class="rota-live" hidden></div>`;
    sujo.clear(); ABAS.forEach(([k]) => sujo.add(k)); mostra(t, true); if (liveId()) abreLive(false);
  }
  function mostra(t, ini) {
    const s = $(`.aba[data-aba="${t}"]`, app); if (sujo.has(t) || !s.dataset.on) render(t);
    $$('.aba', app).forEach((x) => { x.hidden = x !== s; x.style.viewTransitionName = x === s ? 'aba' : ''; });
    const sv = ((S().sc7 || {})[S().d7] || {})[t]; if (sv && s.scrollTop < 2) s.scrollTop = sv;
    const n = $('nav.nav7', app); if (n) { n.outerHTML = D0().nav(L, t); }
    app.dataset.t = t; app.dataset.pronto = '1'; contaConv(); if (ini && primeira) { primeira = false; app.dataset.frio = '1'; setTimeout(() => delete app.dataset.frio, 1400); }
  }
  function contaConv() { $$('[data-n-conv]', app).forEach((n) => (n.textContent = C.convitesPendentes().length || '')); }
  function transita(f, dir) { if (document.startViewTransition && !reduz()) { document.documentElement.dataset.vt = dir || 0; document.startViewTransition(f); } else f(); }
  function irAba(t) { const de = ABAS.findIndex((x) => x[0] === aba()); const pa = ABAS.findIndex((x) => x[0] === t); if (t === aba()) { const s = $(`.aba[data-aba="${t}"]`, app); s.scrollTo({ top: 0, behavior: reduz() ? 'auto' : 'smooth' }); return; } const r = Object.assign({}, S().t7, { [S().d7]: t }); C.set({ t7: r }); transita(() => mostra(t), pa > de ? 1 : -1); }
  function atualiza() { sinc.clear(); sujo.clear(); ABAS.forEach(([k]) => sujo.add(k)); render(aba()); contaConv(); }
  // (porte) dados novos do servidor: marca as abas para conferir; só redesenha o que mudou de fato
  function sincroniza() { ABAS.forEach(([k]) => { sujo.add(k); sinc.add(k); }); render(aba()); contaConv(); }
  // guarda a rolagem de cada aba (volta ao reabrir)
  app.addEventListener('scroll', (ev) => { const s = ev.target; if (!s.classList || !s.classList.contains('aba')) return; clearTimeout(app.st); app.st = setTimeout(() => { const all = Object.assign({}, S().sc7); all[S().d7] = Object.assign({}, all[S().d7], { [s.dataset.aba]: Math.round(s.scrollTop) }); C.set({ sc7: all }); }, 250); }, true);
  // ---- Live em rota própria, por cima das abas (elas continuam montadas)
  function abreLive(anim) { const r = $('.rota-live', app); r.innerHTML = D0().live(L); r.hidden = false; r.dataset.anim = anim ? '1' : ''; foca(false); clearInterval(casca.t); casca.t = setInterval(() => { const x = lv(); if (!x.on || $('.folha')) return; if (x.v + 1 < x.vs.length) { setLv({ v: x.v + 1 }); acende(); } }, 3400); const b = $('.rota-live h1', app); if (b) { b.tabIndex = -1; b.focus({ preventScroll: true }); } }
  function fechaLive() { clearInterval(casca.t); const r = $('.rota-live', app); r.hidden = true; r.innerHTML = ''; const l = Object.assign({}, S().live7); delete l[S().d7]; C.set({ live7: l }); }
  function acende() { const x = lv(); $$('.rota-live .vs[data-v]', app).forEach((b) => { const i = +b.dataset.v; b.dataset.e = i === x.v ? 'on' : i < x.v ? 'foi' : ''; b.setAttribute('aria-current', i === x.v ? 'true' : 'false'); }); foca(true); D0().verso && D0().verso(L, x, $('.rota-live', app)); }
  function foca(s) { const b = $('.rota-live .vs[data-e=on]', app); const c = b && b.closest('.letra'); if (c) c.scrollTo({ top: b.offsetTop - c.clientHeight * .34, behavior: s && !reduz() ? 'smooth' : 'auto' }); }
  // ---- janelas por cima (Escala, Repertório, Nota da banda, Traje), com as palavras do portal real
  let origem = null;
  function folha(tit, html, cls) { fecha(true); origem = document.activeElement; const w = document.createElement('div'); w.className = 'veu'; w.innerHTML = `<div class="folha ${cls || ''}" role="dialog" aria-modal="true" aria-label="${esc(tit)}" tabindex="-1"><header><h2>${esc(tit)}</h2><button type="button" class="fx" data-a="fecha" aria-label="Fechar">${ic('x')}</button></header>${html}</div>`; app.appendChild(w); $('.folha', w).focus({ preventScroll: true }); }
  function fecha(rap) { const w = $('.veu', app); if (!w) return; w.remove(); if (!rap && origem && origem.isConnected) origem.focus({ preventScroll: true }); }
  const F = {
    escala(id) { const o = op(C.ev(id)); folha('Escala', `<p class="f-sub">${esc(o.e.cliente)} · ${o.sem}, ${o.dia} de ${o.mes}, ${o.hora}</p>${o.eq.length ? `<ul class="f-eq">${o.eq.map((x) => `<li>${ic(instr(x.funcao))}<span><b>${esc(x.nome)}${x.nome === C.D.membro.nome ? ' (você)' : ''}</b><small>${esc(x.funcao)} · ${esc(x.tel)}</small></span><em data-st="${x.st}">${x.st === 'confirmado' ? 'Confirmado' : 'Pendente'}</em><a class="f-wa" href="#" data-a="wa" aria-label="Abrir WhatsApp de ${esc(x.nome)}">${ic('fone')}</a></li>`).join('')}</ul>` : '<p><b>Sem escala montada até o momento.</b> A escala deste evento ainda não foi definida pela administração.</p>'}${C.gestor() ? `<button type="button" class="bt-l f-w" data-a="simula" data-t="Montar escala">${ic('gente')}${o.eq.length ? 'Editar' : 'Montar'}</button>` : ''}`); },
    repertorio(id) { const e = C.ev(id); const o = op(e); const sec = { Antessala: '🎶', Cortejo: '🚶', Cerimônia: '⛪', Saída: '🎉', Receptivo: '🎤' }; let n = 0;
      folha('Repertório', `<p class="f-sub">${esc(e.cliente)} · ${o.pg.feitas} de ${o.pg.total} estudadas</p>${o.disp ? (e.repertorio || []).map((s) => `<h3>${esc(s.nome)}</h3>${s.estilo || s.generos ? `<p class="f-peq">${esc([s.estilo, s.obs, s.duracao && 'Duração ' + s.duracao, s.generos, s.artistas].filter(Boolean).join(' · '))}</p>` : ''}<ul class="f-mus">${s.ids.map((m) => { const x = C.mus(m); const ok = C.estudada(id, m); n++; return `<li><span class="f-n">${String(n).padStart(2, '0')}</span><button type="button" class="f-mt" data-a="abre-mus" data-id="${id}" data-m="${m}"><b>${esc(x.titulo)}</b><small>${esc(x.artista)}${x.quemEntra && x.quemEntra !== '—' ? ' · ' + esc(x.quemEntra) : ''} · Tom ${esc(C.tom(id, m))}</small></button><button type="button" class="f-ck" data-a="estuda" data-id="${id}" data-m="${m}" aria-pressed="${ok}" aria-label="${esc(x.titulo)}: ${ok ? 'estudada' : 'marcar como estudada'}">${ic('ok')}</button></li>`; }).join('')}</ul>`).join('') + `${o.cfg.gerais ? `<h3>Falas e orientações gerais</h3><p>${esc(o.cfg.gerais)}</p>` : ''}<div class="f-ac"><button type="button" class="bt-l" data-a="simula" data-t="Abrir player" data-id="${id}">${ic('play')}Abrir player</button><button type="button" class="bt-l" data-a="simula" data-t="Visualizar PDF" data-id="${id}">${ic('pdf')}PDF</button></div>` : '<p>O cliente ainda não enviou o repertório deste evento.</p>'}`); },
    nota(id) { const o = op(C.ev(id)); folha('Instruções do evento', `<p class="f-sub">${esc(o.e.cliente)}</p><p>${esc(o.nota)}</p>${notas(o).map((x) => `<p><b>${x[0]}.</b> ${esc(x[1])}</p>`).join('')}${o.e.notaEm ? `<p class="f-peq">Atualizada em ${esc(String(o.e.notaEm).slice(8, 10) + "/" + String(o.e.notaEm).slice(5, 7))}${o.e.notaPor ? " por " + esc(o.e.notaPor) : ""}</p>` : ""}`); },
    traje(id) { const o = op(C.ev(id)); const t = o.tr; if (!t) return folha('Traje', '<p>Ainda não definido para este evento.</p>'); folha('Traje', `<p class="f-sub">${esc(o.e.cliente)}</p><div class="f-cores">${t.p.cores.map((c) => `<span style="background:${c[1]}"></span>`).join('')}</div><h3>${esc(t.p.nome)}</h3><p><b>${t.tipo === 'obrigatorio' ? 'Traje obrigatório' : 'Referência de inspiração'}.</b> ${esc(t.tons || t.p.cores.map((c) => c[0]).join(' e '))}</p>${t.instrucoes ? `<p>${esc(t.instrucoes)}</p>` : ''}<dl class="f-dl"><div><dt>Masculino</dt><dd>${(t.p.m || []).map(esc).join(', ') || 'Dentro da paleta'}</dd></div><div><dt>Feminino</dt><dd>Vestido, macacão, saia ou conjunto dentro da paleta</dd></div></dl><button type="button" class="bt f-w" data-a="traje-ok" data-id="${o.id}">${ic('ok')}${(S().ok || {})['traje:' + o.id] ? 'Traje separado' : 'Já separei o traje'}</button>`); }
  };
  function aviso(t) { const a = $('#aviso'); a.textContent = t; a.dataset.on = '1'; clearTimeout(aviso.t); aviso.t = setTimeout(() => (a.dataset.on = ''), 2600); }
  const demo = () => ''; const demo0 = () => `<section class="demo"><h2>Demonstração</h2><p>Só existe no protótipo. Muda o momento, o perfil ou a linguagem.</p><div class="f-seg" role="group" aria-label="Momento">${[['hoje', 'Véspera'], ['dia', 'Dia do evento'], ['aovivo', 'Ao vivo, 17h10']].map(([k, r]) => `<button type="button" data-a="cen" data-k="data" data-val="${k}" aria-pressed="${C.proto.data === k}">${r}</button>`).join('')}</div><div class="f-seg" role="group" aria-label="Perfil">${[['musico', 'Músico'], ['gestor', 'Gestor']].map(([k, r]) => `<button type="button" data-a="cen" data-k="papel" data-val="${k}" aria-pressed="${C.proto.papel === k}">${r}</button>`).join('')}</div>${Object.keys(DIR).length > 1 ? `<button type="button" class="bt-l f-w" data-a="capa">${ic('grade')}Ver as outras linguagens</button>` : ''}<p class="f-peq">Dados fictícios. Fotos de domínio público ilustram os locais. O início às 16h30 aparece "em andamento" pela proposta T, ainda não aprovada.</p></section>`;
  const capa = () => `<main class="cp"><header><p>Harmonics · Portal do Membro</p><h1>Cinco linguagens</h1><p>Mesmo menu, mesmas abas e mesmos dados nas cinco. Muda o que acontece dentro de cada aba.</p></header>${Object.keys(DIR).map((k) => `<button type="button" class="cp-c cp-${k}" data-a="dir" data-d="${k}">${DIR[k].capa(L)}<span class="cp-n"><b>${DIR[k].nome}</b><small>${DIR[k].frase}</small></span></button>`).join('')}<p class="cp-p">Protótipo privado, com dados fictícios. Menu real: Home, Solicitações, Agenda, Repertórios e Perfil.</p></main>`;
  // ---- eventos
  app.addEventListener('submit', (ev) => { ev.preventDefault(); const q = ev.target.querySelector('#q7'); if (!q) return; const v = q.value.trim(); C.set({ hl7: v ? { tipo: 'busca', q: v } : null }); render('home'); if (!v) return; const f = $('.aba[data-aba="home"] #q7', app); f && f.blur(); });
  app.addEventListener('change', (ev) => { if (ev.target.matches('[data-a-in=data]') && ev.target.value) { C.set({ hl7: { tipo: 'busca', q: ev.target.value } }); render('home'); } });
  app.addEventListener('click', (ev) => {
    if (ev.target.classList.contains('veu')) return fecha();
    const a = ev.target.closest('[data-a]'); if (!a) return; const id = a.dataset.id; const k = a.dataset.a; const D = D0();
    if (a.tagName === 'A') ev.preventDefault();
    if (D && D.acao && D.acao(k, a, L)) return;
    if (window.__AM_ACOES && window.__AM_ACOES.trata(k, a, L)) return;
    switch (k) {
      case 'dir': C.set({ d7: a.dataset.d }); transita(() => { casca(); scrollTo(0, 0); }); history.replaceState(null, '', '#' + a.dataset.d); break;
      case 'capa': fecha(true); C.set({ d7: null }); transita(() => casca()); history.replaceState(null, '', location.pathname); break;
      case 'aba': irAba(a.dataset.t); break;
      case 'live': { const l = Object.assign({}, S().live7, { [S().d7]: id }); C.set({ live7: l }); transita(() => abreLive(true), 1); break; }
      case 'sai-live': transita(() => fechaLive(), -1); break;
      case 'fecha': fecha(); break;
      case 'mes': { const y = Object.assign({}, S().ym7); const k2 = a.dataset.k; y[k2] = C.somaMes(y[k2] || C.ymAtual(), +a.dataset.n); C.set({ ym7: y }); render(k2 === 'ag' ? 'escalas' : 'repertorios'); const b = $(`.aba:not([hidden]) [data-a=mes][data-n="${a.dataset.n}"]`, app); b && b.focus({ preventScroll: true }); break; }
      case 'hl': C.set({ hl7: { tipo: a.dataset.tipo, id: a.dataset.k } }); render('home'); { const s = $('.aba[data-aba="home"]', app); const t = $('.hl-lista', s); t && s.scrollTo({ top: t.offsetTop - 12, behavior: reduz() ? 'auto' : 'smooth' }); } break;
      case 'hl-dia': C.set({ hl7: { tipo: 'busca', q: a.dataset.iso } }); render('home'); { const s = $('.aba[data-aba="home"]', app); const t = $('.hl-lista', s); t && s.scrollTo({ top: t.offsetTop - 12, behavior: reduz() ? 'auto' : 'smooth' }); } break;
      case 'hl-sai': C.set({ hl7: null }); render('home'); break;
      case 'aceitar': case 'recusar': C.responder(id, k === 'aceitar' ? 'accept' : 'decline'); atualiza(); if (k === 'aceitar') irAba('escalas'); break;
      case 'rota': C.set({ ok: Object.assign({}, S().ok, { ['rota:' + id]: 1 }) }); aviso('O Maps abriria aqui com o nome do local (simulado).'); break;
      case 'escala': case 'repertorio': case 'nota': case 'traje': F[k](id); break;
      case 'traje-ok': C.set({ ok: Object.assign({}, S().ok, { ['traje:' + id]: 1 }) }); atualiza(); F.traje(id); aviso('Traje separado.'); break;
      case 'estuda': C.marcarEstudada(id, a.dataset.m); atualiza(); if ($('.folha')) { F.repertorio(id); const b = $(`.f-ck[data-m="${a.dataset.m}"]`); b && b.focus(); } break;
      case 'abre-mus': { fecha(true); const l = fila(C.ev(id)); C.set({ lv6: { id, m: Math.max(0, l.indexOf(a.dataset.m)), v: 0, on: true }, live7: Object.assign({}, S().live7, { [S().d7]: id }) }); transita(() => abreLive(true), 1); break; }
      case 'wa': aviso('O WhatsApp abriria com a mensagem pronta (simulado).'); break;
      case 'simula': aviso(a.dataset.t + ': simulado no protótipo.'); break;
      case 'bloq-sai': { const b = (S().bloq7 || C.D.bloqueios).filter((_, i) => i !== +a.dataset.i); C.set({ bloq7: b }); render('perfil'); aviso('Data liberada.'); break; }
      case 'bloq-add': { const b = (S().bloq7 || C.D.bloqueios).concat([['2027-02-06', '']]); C.set({ bloq7: b }); render('perfil'); aviso('Data bloqueada (simulado).'); break; }
      case 'sair': aviso('Sair da conta limparia o aparelho (simulado).'); break;
      case 'cen': if (a.dataset.k === 'papel') { const keep = { d7: S().d7, t7: S().t7 }; C.trocaConta(a.dataset.val); C.set(keep); } else C.setProto({ data: a.dataset.val }); C.set({ hl7: null, lv6: null }); casca(); aviso('Demonstração: ' + a.textContent); break;
      case 'verso': setLv({ v: +a.dataset.v }); acende(); break;
      case 'lv-on': setLv({ on: !lv().on }); abreLive(false); { const b = $('.rota-live [data-a=lv-on]', app); b && b.focus({ preventScroll: true }); } break;
      case 'lv-mus': { const x = lv(); const m = Math.max(0, Math.min(x.l.length - 1, +a.dataset.n === 0 ? 0 : x.m + +a.dataset.n)); setLv({ m, v: 0 }); abreLive(false); break; }
      case 'tom': { const x = lv(); C.gravarTom(x.e.id, x.mid, C.transpor(x.tom, +a.dataset.n), true); abreLive(false); aviso('Tom só para você (opção não aprovada): ' + lv().tom); break; }
    }
  });
  document.addEventListener('keydown', (e) => { if (!app.isConnected) return; if (e.key === 'Escape') { if ($('.folha')) fecha(); else if (liveId() && !$('.rota-live').hidden) transita(() => fechaLive(), -1); } if (e.key === 'Tab' && $('.folha')) { const f = $$('button,a,input,[tabindex="0"]', $('.folha')); if (!f.length) return; const a = f[0], z = f[f.length - 1]; if (e.shiftKey && (document.activeElement === a || document.activeElement === $('.folha'))) { z.focus(); e.preventDefault(); } else if (!e.shiftKey && document.activeElement === z) { a.focus(); e.preventDefault(); } } });
  // números que sobem uma vez, só na abertura fria
  function conta(raiz) { if (reduz() || !app.dataset.frio) return; $$('[data-conta]', raiz).forEach((n) => { const z = +n.textContent; if (!z) return; const t0 = performance.now(); const f = (t) => { const k = Math.min(1, (t - t0) / 700); n.textContent = Math.round(z * (1 - Math.pow(1 - k, 3))); if (k < 1) requestAnimationFrame(f); }; n.textContent = '0'; requestAnimationFrame(f); }); }
  // parallax leve no destaque da aba (só transform, uma camada)
  function parallax(s, sel, k) { const el = $(sel, s); if (!el || reduz()) return; let r = 0; s.addEventListener('scroll', () => { if (r) return; r = requestAnimationFrame(() => { r = 0; el.style.transform = `translate3d(0,${(s.scrollTop * k).toFixed(1)}px,0) scale(1.08)`; }); }, { passive: true }); }
  const L = { render, atualiza, sincroniza, irAba, transita, F, folha, fecha, abreLive, C, S, $, $$, esc, ic, instr, img, foto, foco, op, M, ABAS, aba, situ, tempo, amostras, extras, notas, noiva, mesNav, busca, atalhos, lista, lv, setLv, linhasLetra, h, reduz, fila, aviso, demo, conta, parallax, ativoOuProx };
  window.LAB = { L, inicia() { const x = location.hash.slice(1); const um = Object.keys(DIR).length === 1 ? Object.keys(DIR)[0] : null; C.set({ d7: DIR[x] ? x : um }); casca(); addEventListener('hashchange', () => { const n = location.hash.slice(1); if ((DIR[n] ? n : um) !== S().d7) { C.set({ d7: DIR[n] ? n : um }); casca(); } }); } };
})();
