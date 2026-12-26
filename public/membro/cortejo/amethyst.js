// CORTEJO AMETHYST · Home do Portal do Membro. Data é movimento: cada dia da semana é um ponto do cortejo (sequência real de quadros),
// e trocar a data por toque, seta, seletor ou arrastando o próprio corredor faz a noiva avançar ou recuar com a câmera. Determinístico e reversível.
DIR.amethyst = {
  nome: 'Cortejo Amethyst', frase: 'Data é movimento',
  N: 97, quadro: (i) => `/membro/cortejo/q${String(i + 1).padStart(3, '0')}.webp`,
  iso: (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`,
  dataDe: (iso) => new Date(iso + 'T12:00'),
  semanaDe(L, iso) { const d = this.dataDe(iso); const seg = new Date(d); seg.setDate(d.getDate() - ((d.getDay() + 6) % 7)); const hj = this.iso(L.C.agora()); const ag = L.C.agenda();
    return Array.from({ length: 7 }, (_, i) => { const x = new Date(seg); x.setDate(seg.getDate() + i); const k = this.iso(x); return { iso: k, n: x.getDate(), sigla: L.C.DIAS[x.getDay()].slice(0, 3), dia: L.C.DIAS[x.getDay()], mes: L.C.MESES[x.getMonth()], hoje: k === hj, qtd: ag.filter((e) => e.data === k).length, i }; }); },
  // eventos que não são casamento trocam a cena por um salão de concerto neutro (sem presumir noiva)
  casamento: (e) => e.ocasiao ? e.ocasiao === 'casamento' : e.cliente.includes(' & '),
  cenaDe(L, iso) { const l = L.C.agenda().filter((e) => e.data === iso); return l.length && !l.some((e) => this.casamento(e)) ? 'neutro' : 'cortejo'; },
  sel(L) { const hj = this.iso(L.C.agora()); return L.S().amDia && L.S().amDiaRef === hj ? L.S().amDia : hj; },
  ic2: { notif: 'M6 16V11a6 6 0 1 1 12 0v5l1.500 2h-15zM10 20.500h4' },
  nav: (L, t) => `<nav class="nav7 am-nav" aria-label="Menu">${L.ABAS.map(([k, r, i]) => `<button type="button" data-a="aba" data-t="${k}" aria-current="${t === k ? 'page' : 'false'}">${t === k ? '<span class="ind" aria-hidden="true"></span>' : ''}${L.ic(i)}<span>${r}</span>${k === 'pendentes' ? '<em class="sel" data-n-conv></em>' : ''}</button>`).join('')}</nav>`,
  topo(L, sub) { const m = L.C.D.membro; return `<header class="am-top"><span class="am-mono" aria-hidden="true">H</span><span class="am-marca"><b>Harmonics</b><small>${sub || 'Central do membro'}</small></span><button type="button" class="am-r" data-a="notificacoes" aria-label="Notificações">${L.ic('sino')}</button><button type="button" class="am-av" data-a="aba" data-t="perfil" aria-label="Perfil de ${L.esc(m.nome)}">${m.iniciais}</button></header>`; },
  fatos(L, o) { return `<dl class="am-fatos"><div><dt>Horário</dt><dd>${o.hora}</dd></div><div><dt>Chegada</dt><dd>${o.cheg}</dd></div><div><dt>Formação</dt><dd>${L.esc(o.formacao || '—')}</dd></div>${o.funcao && o.p === 'minha' ? `<div><dt>Minha função</dt><dd>${L.esc(o.funcao)}</dd></div>` : ''}</dl>`; },
  acoes(L, o) { return `<div class="am-ac">${L.atalhos(o, 1).map((x, i) => `<button type="button" class="${i ? 'am-b2' : 'am-b1'}" data-a="${x.a}" data-id="${o.id}">${L.ic(i ? x.i : 'nota')}<span>${x.r}</span></button>`).join('')}</div>`; },
  cartaoDia(L, o, grande) { const ex = L.extras(o); return `<article class="am-ev${grande ? '' : ' am-ev-s'}" data-c="${o.cor}"><p class="am-sit">${o.feito && /Conclu/i.test(o.cont) ? '' : L.tempo(o)}${L.situ(o)}</p><h3><button type="button" data-a="escala" data-id="${o.id}">${L.esc(o.e.cliente)}</button></h3><p class="am-lug">${L.ic('mapa')}<span>${L.esc(o.e.local)}${o.e.cidade ? ', ' + L.esc(o.e.cidade) : ''}</span></p>${o.vivo ? `<p class="am-vivo">${L.esc(o.t.det)}</p>` : ''}${this.fatos(L, o)}${ex.length ? `<p class="am-ex">${ex.map((x) => `<span>${L.esc(x)}</span>`).join('')}</p>` : ''}${o.tr ? `<button type="button" class="am-traje" data-a="traje" data-id="${o.id}">${L.amostras(o)}<span>${L.esc(o.tr.p.nome)}</span>${L.ic('seta')}</button>` : ''}${grande ? this.acoes(L, o) : ''}</article>`; },
  linha: (L, o) => `<button type="button" class="am-row" data-a="escala" data-id="${o.id}"><span class="am-dt"><b>${o.dia}</b>${o.mc}</span><span><b>${L.esc(o.e.cliente)}</b><small>${o.hora} · ${L.esc(o.e.local || o.formacao)}</small></span>${L.ic('seta')}</button>`,
  painel(L) {
    const iso = this.sel(L); const d = this.dataDe(iso); const ord = (l) => l.slice().sort((a, b) => (a.data + a.hora).localeCompare(b.data + b.hora));
    const evs = ord(L.C.agenda().filter((e) => e.data === iso)).map(L.op); const prox = L.C.proximos()[0] && L.op(L.C.proximos()[0]); const rot = `${L.C.DIAS[d.getDay()]}, ${d.getDate()} de ${L.C.MESES[d.getMonth()]}`;
    return `<h2 class="am-h2">${iso === this.iso(L.C.agora()) ? 'Hoje' : L.esc(rot)}</h2>${evs.length ? evs.map((o, i) => this.cartaoDia(L, o, i === 0)).join('') : `<p class="am-vazio">Nenhum compromisso seu neste dia.</p>`}
      ${prox && !evs.some((o) => o.id === prox.id) ? `<section class="am-prox"><h2 class="am-h2">Próximo evento</h2>${this.cartaoDia(L, prox, true)}</section>` : ''}`;
  },
  home(L, M) {
    const iso = this.sel(L); const sem = this.semanaDe(L, iso); const k = sem.findIndex((s) => s.iso === iso); const d = this.dataDe(iso);
    const topo = `${this.topo(L)}<div class="am-ola"><h1>${L.esc(M.saud)}, ${L.esc(M.nome)}</h1><p>Cada data, um novo encontro.</p></div>${L.busca(M, 'am-bq')}`;
    if (M.lista) return `<div class="am-pad">${topo}${L.lista(M, 'hl-lista am-sec', (x) => this.linha(L, x))}</div>`;
    return `<div class="am-pad">${topo}</div>
      <section class="am-cortejo" aria-label="Cortejo da semana: arraste para mudar a data" data-k="${k}" data-cena="${this.cenaDe(L, iso)}" style="--k:${k}">
        <img class="am-poster" src="/membro/cortejo/poster-mini.jpg" alt="" aria-hidden="true"><canvas class="am-cv" aria-hidden="true"></canvas><img class="am-neutro" src="/membro/cortejo/neutro.webp" alt="" aria-hidden="true" loading="lazy" decoding="async"><span class="am-bok" aria-hidden="true"></span><span class="am-grao" aria-hidden="true"></span><span class="am-scrim" aria-hidden="true"></span>
        <p class="am-quando" aria-live="polite"><small>${L.C.DIAS[d.getDay()]}</small><b>${d.getDate()} de ${L.C.MESES[d.getMonth()]}</b></p><div class="am-setas"><button type="button" class="am-seta" data-a="am-sem" data-n="-1" aria-label="Semana anterior">${L.ic('volta')}</button><button type="button" class="am-seta" data-a="am-sem" data-n="1" aria-label="Próxima semana">${L.ic('seta')}</button></div>
        <div class="am-sem" role="group" aria-label="Semana de ${sem[0].n} a ${sem[6].n} de ${sem[6].mes}">
          <div class="am-dias"><span class="am-pil" style="--k:${k}" aria-hidden="true"></span>${sem.map((s) => `<button type="button" data-a="am-dia" data-iso="${s.iso}" aria-pressed="${s.iso === iso}" data-hoje="${s.hoje ? 1 : ''}" aria-label="${s.dia}, ${s.n} de ${s.mes}${s.hoje ? ', hoje' : ''}: ${s.qtd ? s.qtd + ' compromisso' + (s.qtd > 1 ? 's' : '') : 'sem compromissos'}"><small>${s.sigla}</small><b>${s.n}</b><i data-q="${Math.min(3, s.qtd)}" aria-hidden="true"></i></button>`).join('')}</div></div></section>
      <div class="am-pad">
        <section class="am-dia" aria-live="polite">${this.painel(L)}</section>
        <div class="am-ind"><button type="button" data-a="aba" data-t="pendentes"><b data-conta>${M.ind.convites}</b><span>Convites</span></button><button type="button" data-a="hl" data-tipo="mes"><b data-conta>${M.ind.mes}</b><span>Este mês</span></button><button type="button" data-a="hl" data-tipo="estudar"><b data-conta>${M.ind.estudar}</b><span>Para estudar</span></button></div>
        <section class="am-sec"><h2 class="am-h2">Preparação musical</h2>${M.prep ? `<button type="button" class="am-prep" data-a="repertorio" data-id="${M.prep.id}"><span class="am-anel" style="--p:${M.prep.pg.total ? M.prep.pg.feitas / M.prep.pg.total : 0}" aria-hidden="true"></span><span><small>Estudar repertório</small><b>${L.esc(M.prep.e.cliente)}</b><em>${M.prep.pg.feitas} de ${M.prep.pg.total} estudadas</em></span>${L.ic('seta')}</button>` : '<p class="am-vazio">Ainda não há repertórios disponíveis para os próximos eventos.</p>'}</section>
        ${M.alertas.length ? `<section class="am-sec am-al"><h2 class="am-h2">Atenção operacional</h2>${M.alertas.map((x) => `<button type="button" data-a="hl" data-tipo="alerta" data-k="${x.id}" data-tom="${x.tom}"><i aria-hidden="true">${L.ic('alerta')}</i><span>${x.rotulo}</span><b>${x.lista.length}</b></button>`).join('')}<p class="am-nota">Só aparece para quem tem permissão de gestão. Próximos eventos da agenda autorizada.</p></section>` : ''}
      </div>`;
  },
  // ---- motor do cortejo: quadros por prioridade, desenho em canvas, mola até o alvo, arraste contínuo
  cena: { img: [], pos: 0, alvo: 0, raf: 0, cv: null, vivo: false, carregando: false },
  alvoDe(k) { return k / 6 * (this.N - 1); },
  // orçamento do PDOS (Scroll Cinema): ~48 MB decodificados no celular. Quadros (900x1350 no arquivo) decodificados a 630x945 (2,4 MB);
  // ficam residentes os 7 quadros-chave (um por dia) e uma janela de 7 de cada lado da posição; o resto é descartado.
  chaves() { return [0, 1, 2, 3, 4, 5, 6].map((k) => Math.round(this.alvoDe(k))); },
  leve() { const c = navigator.connection; return matchMedia('(prefers-reduced-motion:reduce)').matches || !!(c && (c.saveData || /2g/.test(c.effectiveType || ''))); },
  carregar(L) { const c = this.cena; const N = this.N; const ch = this.chaves(); const leve = this.leve(); const JAN = 6;
    const quer = new Set(ch); if (!leve) { const p = Math.round(c.alvo); for (let i = Math.max(0, p - JAN); i <= Math.min(N - 1, p + JAN); i++) quer.add(i); }
    this.quer = quer; c.img.forEach((im, i) => { if (im && !quer.has(i)) { im.close && im.close(); c.img[i] = null; } });
    const fila = [...quer].filter((i) => !c.img[i] && !(c.pend || (c.pend = new Set())).has(i)).sort((a, b) => (ch.includes(b) - ch.includes(a)) || Math.abs(a - c.alvo) - Math.abs(b - c.alvo));
    const um = (i) => { c.pend.add(i); return fetch(this.quadro(i)).then((r) => r.blob()).then((bl) => createImageBitmap(bl, { resizeWidth: 616, resizeHeight: 924, resizeQuality: 'high' })).then((im) => { if (!this.quer || !this.quer.has(i) || c.img[i]) { im.close && im.close(); return; } c.img[i] = im; c.decod = (c.decod || 0) + 1; if (Math.abs(i - c.pos) < 2 || Math.abs(i - c.alvo) < 1) this.pede(); }).catch(() => {}).finally(() => c.pend.delete(i)); };
    let ativos = 0; const prox = () => { while (ativos < 3 && fila.length) { const i = fila.shift(); ativos++; um(i).finally(() => { ativos--; prox(); }); } }; prox(); },
  memoria() { const c = this.cena; return c.img.filter(Boolean).length; },
  pede() { const c = this.cena; if (!c.raf) c.raf = requestAnimationFrame((t) => this.passo(t)); },
  passo(t) { const c = this.cena; c.raf = 0; if (!c.cv || !c.cv.isConnected) return; const dt = Math.min(48, t - (c.t || t)); c.t = t;
    if (!c.arrasto) { const d = c.alvo - c.pos; if (Math.abs(d) < .04) c.pos = c.alvo; else c.pos += d * (1 - Math.exp(-dt / 120)); }
    this.desenha(); if (c.pos !== c.alvo || c.arrasto) this.pede(); else c.t = 0; },
  desenha() { const c = this.cena; const cv = c.cv; const x = cv.getContext('2d'); const W = cv.width, H = cv.height; if (!W || !H) return; const f = Math.max(0, Math.min(this.N - 1, c.pos));
    const a = Math.floor(f), b = Math.ceil(f); let ia = c.img[a]; const ib = c.img[b];
    if (!ia) { let k = 1; while (k < 4 && !ia) { ia = c.img[a - k] || c.img[a + k]; k++; } } if (!ia) { if (!c.vivo && this.leve()) { const ch = this.chaves().reduce((m, i) => Math.abs(i - f) < Math.abs(m - f) ? i : m); ia = c.img[ch]; } if (!ia) return; }
    const cover = (im) => { const s = Math.max(W / im.width, H / im.height); const w = im.width * s, h = im.height * s; return [(W - w) / 2, (H - h) * .38, w, h]; };
    x.globalAlpha = 1; x.drawImage(ia, ...cover(ia)); const fr = f - a; if (ib && ia === c.img[a] && b !== a && fr > .02) { x.globalAlpha = fr; x.drawImage(ib, ...cover(ib)); x.globalAlpha = 1; }
    c.desenhado = Math.round(f); const sec = cv.parentElement; if (sec) sec.style.setProperty('--pz', (f / (this.N - 1)).toFixed(3)); if (!c.vivo) { c.vivo = true; cv.classList.add('on'); } },
  monta(L, s) {
    const sec = L.$('.am-cortejo', s); if (!sec) return; const c = this.cena; const cv = L.$('.am-cv', sec); c.cv = cv; c.vivo = false;
    let pxPorDia = 130; const mede = () => { const r = sec.getBoundingClientRect(); const dpr = Math.min(2, devicePixelRatio || 1); const w = Math.round(r.width * dpr), h = Math.round(r.height * dpr); if (!w || !h) return; pxPorDia = r.width * .34; if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; this.desenha(); } };
    cv.width = cv.height = 0; mede(); if (c.ro) c.ro.disconnect(); c.ro = new ResizeObserver(mede); c.ro.observe(sec);
    const k = +sec.dataset.k; c.alvo = this.alvoDe(k); if (!c.ini) { c.pos = c.alvo; c.ini = 1; } this.carregar(L); this.pede();
    // arraste no próprio corredor: segue o dedo quadro a quadro e solta na data mais próxima
    let x0 = 0, p0 = 0, mov = false, id = null;
    sec.addEventListener('pointerdown', (e) => { if (e.target.closest('button')) return; id = e.pointerId; x0 = e.clientX; p0 = c.pos; mov = false; }, { passive: true });
    sec.addEventListener('pointermove', (e) => { if (e.pointerId !== id) return; const dx = e.clientX - x0; if (!mov && Math.abs(dx) > 8) { mov = true; c.arrasto = true; sec.setPointerCapture(id); sec.classList.add('arr'); }
      if (mov) { if (!c.ultCarga || Math.abs(c.pos - c.ultCarga) > 4) { c.ultCarga = c.pos; c.alvo = c.pos; this.carregar(L); } c.pos = Math.max(-(this.N - 1) / 6, Math.min((this.N - 1) * 7 / 6, p0 - dx / pxPorDia * (this.N - 1) / 6)); this.pede(); const kk = Math.round(c.pos / (this.N - 1) * 6); const pil = L.$('.am-pil', sec); if (pil) pil.style.setProperty('--k', Math.max(0, Math.min(6, kk))); } }, { passive: true });
    const solta = (e) => { if (e.pointerId !== id) return; id = null; if (!mov) return; c.arrasto = false; sec.classList.remove('arr'); const kk = Math.round(c.pos / (this.N - 1) * 6); const sem = this.semanaDe(L, this.sel(L)); const dd = this.dataDe(sem[0].iso); dd.setDate(dd.getDate() + kk); if (kk < 0 || kk > 6) c.pos = this.alvoDe(kk < 0 ? 6 : 0); this.escolhe(L, this.iso(dd)); };
    if (!this.vis) { this.vis = 1; document.addEventListener('visibilitychange', () => { if (!document.hidden && this.cena.cv && this.cena.cv.isConnected) { this.cena.vivo = false; this.desenha(); } }); }
    sec.addEventListener('pointerup', solta); sec.addEventListener('pointercancel', solta);
    sec.addEventListener('keydown', (e) => { if (!e.target.closest('.am-dias')) return; if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); this.anda(L, e.key === 'ArrowRight' ? 1 : -1); } });
  },
  // troca de data: o movimento vai junto com o seletor e o painel do dia; nada recarrega
  escolhe(L, iso, foco) {
    const s = L.$('.aba[data-aba="home"]'); const sec = L.$('.am-cortejo', s); const antes = this.sel(L); const mesmaSemana = this.semanaDe(L, antes)[0].iso === this.semanaDe(L, iso)[0].iso;
    L.C.set({ amDia: iso, amDiaRef: this.iso(L.C.agora()) }); const sem = this.semanaDe(L, iso); const k = sem.findIndex((x) => x.iso === iso); const c = this.cena;
    if (!mesmaSemana || !sec) { const top = s.scrollTop; L.render('home'); s.scrollTop = top; if (!mesmaSemana) { c.pos = this.alvoDe(k); } const b = L.$(`.am-dias [data-iso="${iso}"]`, s); if (b && foco !== false) b.focus({ preventScroll: true }); return; }
    c.alvo = this.alvoDe(k); if (L.reduz()) c.pos = c.alvo; this.carregar(L); this.pede(); sec.dataset.k = k; sec.style.setProperty('--k', k); sec.dataset.cena = this.cenaDe(L, iso); L.$('.am-pil', sec).style.setProperty('--k', k);
    L.$$('.am-dias [data-iso]', sec).forEach((b) => b.setAttribute('aria-pressed', b.dataset.iso === iso)); const d = this.dataDe(iso);
    L.$('.am-quando', sec).innerHTML = `<small>${L.C.DIAS[d.getDay()]}</small><b>${d.getDate()} de ${L.C.MESES[d.getMonth()]}</b>`; const p = L.$('.am-dia', s); p.classList.remove('troca'); void p.offsetWidth; p.innerHTML = this.painel(L); p.classList.add('troca');
  },
  anda(L, n) { const sem = this.semanaDe(L, this.sel(L)); const k = sem.findIndex((x) => x.iso === this.sel(L)); const d = this.dataDe(sem[k].iso); d.setDate(d.getDate() + n); this.escolhe(L, this.iso(d)); },
  acao(k, a, L) {
    if (k === 'am-dia') { this.escolhe(L, a.dataset.iso); return true; }
    if (k === 'am-sem') { const d = this.dataDe(this.sel(L)); d.setDate(d.getDate() + 7 * +a.dataset.n); this.escolhe(L, this.iso(d)); return true; }
    return false;
  },
  // (porte) sincronização de dados com a Home aberta: a cena continua montada (mesmo canvas, mesmos quadros, sem fade e sem
  // remontar o arraste). Compara o HTML novo com o da última renderização e troca só os blocos que mudaram.
  mantem(L, t, s, ant, html) {
    if (t !== 'home' || !ant) return false; const sec = L.$('.am-cortejo', s); const c = this.cena; if (!sec || !c.cv || !sec.contains(c.cv)) return false;
    const A = document.createElement('template'), B = document.createElement('template'); A.innerHTML = ant; B.innerHTML = html;
    const a = [...A.content.children], b = [...B.content.children], v = [...s.children]; const iS = v.indexOf(sec);
    if (a.length !== b.length || v.length !== b.length || !a[iS].matches('.am-cortejo') || !b[iS].matches('.am-cortejo')) return false;
    const foco = document.activeElement; const tr = [];
    const troca = (vv, aa, bb) => { if (!vv || !aa || !bb || aa.outerHTML === bb.outerHTML) return; let cam = null;
      if (foco && vv.contains(foco)) { cam = []; for (let n = foco; n !== vv; n = n.parentElement) cam.unshift([...n.parentElement.children].indexOf(n)); }
      vv.replaceWith(bb); tr.push(bb); if (cam) { let n = bb; for (const i of cam) n = n && n.children[i]; if (n && n.focus) n.focus({ preventScroll: true }); } };
    v.forEach((vv, i) => { const aa = a[i], bb = b[i];
      if (i === iS) { ['.am-quando', '.am-sem'].forEach((q) => troca(vv.querySelector(q), aa.querySelector(q), bb.querySelector(q))); vv.dataset.k = bb.dataset.k; vv.dataset.cena = bb.dataset.cena; vv.style.setProperty('--k', bb.dataset.k); return; }
      if (aa.outerHTML === bb.outerHTML) return; const fv = [...vv.children], fa = [...aa.children], fb = [...bb.children];
      if (fb.length && fv.length === fb.length && fa.length === fb.length && aa.cloneNode(false).outerHTML === bb.cloneNode(false).outerHTML) fv.forEach((f, j) => troca(f, fa[j], fb[j])); else troca(vv, aa, bb); });
    tr.forEach((n) => { L.conta(n); const di = n.matches('[data-a-in=data]') ? n : n.querySelector('[data-a-in=data]'); if (di) di.addEventListener('change', (e) => { if (e.target.value) { e.stopPropagation(); this.escolhe(L, e.target.value); } }, true); });
    const al = this.alvoDe(+sec.dataset.k); if (!c.arrasto && al !== c.alvo) { c.alvo = al; if (L.reduz()) c.pos = al; this.carregar(L); this.pede(); }
    return true;
  },
  depois(L, t, s) { if (t === 'home') { L.conta(s); this.monta(L, s); const di = L.$('[data-a-in=data]', s); if (di) di.addEventListener('change', (e) => { if (e.target.value) { e.stopPropagation(); this.escolhe(L, e.target.value); } }, true); } }
};
