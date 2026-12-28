// CORTEJO AMETHYST · reforma de 27/12/2026 (autorização do dono: "conclusão integral das reformas pendentes").
// Camada sobre o porte literal: não altera comum3/casca/amethyst/amethyst-abas; acrescenta ou substitui só estas telas:
//  · Ficha do evento (toque no nome ou na data): o dia em linha do tempo, formação da cerimônia e do receptivo, traje, notas.
//  · Escala com as fotos já cadastradas dos colegas (iniciais quando não há foto), ícone por função e status reais.
//  · Repertório por momento (tom, quem entra, observação da noiva, estudadas) e player próprio sobre o motor real de vídeo.
//  · Perfil completo: foto editável, métricas, trajetória sem parede de texto, conta, compromissos, segurança, suporte.
//  · Atenção operacional com a ação de cada alerta (só aparece para quem tem a permissão).
(() => {
  const A = DIR.amethyst; if (!A || A._reforma) return; A._reforma = 1;
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const P = {
    camera: 'M4 8h3l2-3h6l2 3h3v11H4zM12 17a4 4 0 100-8 4 4 0 000 8',
    escudo: 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z',
    ajuda: 'M12 21a9 9 0 100-18 9 9 0 000 18M9.5 9a2.5 2.5 0 015 .5c0 1.7-2.5 2-2.5 4M12 17h.01',
    agenda: 'M4 6h16v14H4zM4 10h16M9 3v4M15 3v4',
    porta: 'M5 21V4h10v17M15 8h4v13M11 12h.01',
    flor: 'M12 7a3 3 0 110 6 3 3 0 010-6M12 3v4M12 13v8M7 9l3 2M17 9l-3 2',
    taca: 'M8 3h8l-1 7a3 3 0 01-6 0zM12 13v6M8 21h8',
    vela: 'M12 3c1.5 2 2 3 2 4a2 2 0 01-4 0c0-1 .5-2 2-4M10 11h4v10h-4z',
    lixo: 'M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13',
    lista: 'M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01',
    expande: 'M4 14v6h6M20 10V4h-6M4 20l7-7M20 4l-7 7',
    reduz: 'M10 4v6H4M14 20v-6h6M4 10l6-6M20 14l-6 6',
    lapis: 'M4 20h4L19 9l-4-4L4 16zM14 6l4 4',
    volta: 'M15 5l-7 7 7 7',
    sobe: 'M6 15l6-6 6 6',
    desce: 'M6 9l6 6 6-6',
    rola: 'M12 4v14M7 13l5 5 5-5M6 4h12',
    pausa: 'M9 5v14M15 5v14',
  };
  const ic2 = (n) => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${P[n]}"/></svg>`;
  const pad = (n) => String(n).padStart(2, '0'); const hm = (d) => pad(d.getHours()) + ':' + pad(d.getMinutes()); const hh = (L, d) => L.h(hm(d));
  const X = () => window.__AM_EXTRA || {};
  const ponte = () => window.__AM_ACOES;
  const MOM = { antessala: 'vela', cortejo: 'flor', cerimonia: 'okc', saida: 'seta', receptivo: 'taca' };
  const icMom = (L, nome) => { const k = MOM[L.C.norm(nome || '').split(' ')[0]]; return k ? (P[k] ? ic2(k) : L.ic(k)) : L.ic('nota'); };
  const ini = (nome) => (String(nome || '').trim().split(/\s+/).filter(Boolean).slice(0, 2).map((p) => (p.match(/\p{L}/u) || [''])[0]).join('').toUpperCase()) || '·';
  // avatar: foto já cadastrada (URL assinada curta) por cima das iniciais; se a foto falhar, ficam as iniciais
  const av = (nome, foto, cls) => `<span class="am-av3 ${cls || ''}" aria-hidden="true"><b>${esc(ini(nome))}</b>${foto ? `<img src="${esc(foto)}" alt="" loading="lazy" decoding="async" onerror="this.remove()">` : ''}</span>`;

  // ---------- FICHA DO EVENTO ----------
  function linhaDoDia(L, o) {
    const e = o.e; const ini0 = new Date(e.data + 'T' + e.hora); const sv = o.sv || [];
    const ante = sv.find((s) => /ante/i.test(s.tipo) || /antess?ala/i.test(s.nome)); const antMin = ante && ante.min ? ante.min : (/^\d+/.test(o.ante) ? parseInt(o.ante, 10) : 0);
    const rec = sv.find((s) => /recep/i.test(s.tipo) || /recep/i.test(s.nome));
    const fim = L.C.fimPrevisto ? L.C.fimPrevisto(e) : null;
    const passos = [{ h: o.cheg, d: new Date(e.data + 'T' + o.cheg), rot: 'Chegada da equipe', det: 'Montagem e passagem de som', ic: L.ic('relogio') }];
    if (o.ante) passos.push({ h: antMin ? hh(L, new Date(ini0 - antMin * 60000)) : '', d: antMin ? new Date(ini0 - antMin * 60000) : null, rot: 'Antessala', det: antMin ? antMin + ' min antes da cerimônia' : 'Incluída', ic: ic2('vela') });
    passos.push({ h: o.hora, d: ini0, rot: 'Cerimônia', det: [o.formacao, o.instrumentos].filter(Boolean).join(' · '), ic: L.ic('okc') });
    if (o.rec) passos.push({ h: hh(L, new Date(+ini0 + 60 * 60000)), d: new Date(+ini0 + 60 * 60000), rot: 'Receptivo', det: [rec && rec.formacao, rec && rec.funcoes, o.rec].filter(Boolean).join(' · '), ic: ic2('taca') });
    if (fim && o.t.fase !== 'cancelado') passos.push({ h: hh(L, fim), d: fim, rot: 'Término previsto', det: 'Estimativa pelos serviços contratados', ic: L.ic('ok'), fim: 1 });
    const hoje = ['hoje', 'andamento', 'encerrando'].includes(o.t.fase); const agora = L.C.agora();
    let atual = -1; if (hoje) passos.forEach((p, i) => { if (p.d && agora >= p.d) atual = i; });
    return `<ol class="am-fd" aria-label="Seu dia">${passos.map((p, i) => `<li data-st="${!hoje || o.feito ? (o.feito ? 'feito' : '') : i < atual ? 'feito' : i === atual ? 'agora' : ''}"${i === atual && hoje && !o.feito ? ' aria-current="step"' : ''}><span class="am-fd-h">${esc(p.h) || '—'}</span><span class="am-fd-p" aria-hidden="true">${p.ic}</span><span class="am-fd-t"><b>${esc(p.rot)}</b>${p.det ? `<small>${esc(p.det)}</small>` : ''}</span></li>`).join('')}</ol>`;
  }
  function ficha(L, id) {
    const e = L.C.ev(id); if (!e) return; const o = L.op(e); const sv = o.sv || [];
    const rec = sv.find((s) => /recep/i.test(s.tipo) || /recep/i.test(s.nome));
    const outros = sv.filter((s) => s !== rec && !/primary|cerim/i.test(s.tipo + ' ' + s.nome) && !/ante/i.test(s.tipo + ' ' + s.nome) && (s.nome || s.formacao));
    const fatos = [['Cerimônia', [o.formacao, o.instrumentos].filter(Boolean).join(' · ') || '—', L.ic('okc')]];
    if (o.funcao) fatos.push(['Minha função', o.funcao, L.ic(L.instr(o.funcao))]);
    if (o.rec) fatos.push(['Receptivo', [rec && rec.formacao, rec && rec.funcoes].filter(Boolean).join(' · ') || o.rec, ic2('taca')]);
    if (o.ante) fatos.push(['Antessala', o.ante, ic2('vela')]);
    if (o.som) fatos.push(['Sonorização', 'Incluída neste evento', L.ic('som')]);
    outros.forEach((s) => fatos.push([s.nome || 'Serviço', [s.formacao, s.funcoes, s.duracao].filter(Boolean).join(' · ') || 'Incluído', L.ic('mais')]));
    const notas = [o.nota ? ['Nota da banda', o.nota] : null, ...L.notas(o)].filter(Boolean).concat(sv.filter((s) => s.notas).map((s) => [s.nome || 'Serviço', s.notas]));
    const noiva = L.noiva(o).filter((m) => m && m.obsNoiva);
    const quando = o.e.notaEm ? `Atualizada em ${esc(String(o.e.notaEm).slice(8, 10) + '/' + String(o.e.notaEm).slice(5, 7))}${o.e.notaPor ? ' por ' + esc(o.e.notaPor) : ''}` : '';
    const html = `<section class="am-fh" data-c="${o.cor}"><span class="am-fdt" aria-hidden="true"><small>${esc(o.sc)}</small><b>${o.dia}</b><small>${esc(o.mc)}</small></span>
        <div><p class="am-sit">${L.situ(o)}${o.feito && /Conclu/i.test(o.cont) ? '' : L.tempo(o)}</p><h3 class="am-fnm">${esc(o.e.cliente)}</h3><p class="am-flug">${L.ic('mapa')}<span>${esc(o.e.local || 'Local a confirmar')}</span></p></div></section>
      ${o.vivo && o.t.det ? `<p class="am-vivo">${esc(o.t.det)}</p>` : ''}
      <h3 class="am-fsec">Seu dia</h3>${linhaDoDia(L, o)}
      <h3 class="am-fsec">Formação e serviços</h3><ul class="am-ffat">${fatos.map(([r, v, i]) => `<li><span class="am-fic" aria-hidden="true">${i}</span><span><small>${esc(r)}</small><b>${esc(v)}</b></span></li>`).join('')}</ul>
      <h3 class="am-fsec">Traje</h3>${o.tr ? `<button type="button" class="am-ftr" data-a="traje" data-id="${o.id}"><span class="am-ftr-c" aria-hidden="true">${o.tr.p.cores.map((c) => `<i style="background:${c[1]}"></i>`).join('')}</span><span><b>${esc(o.tr.p.nome)}</b><small>${o.tr.tipo === 'obrigatorio' ? 'Traje obrigatório' : 'Referência de paleta'} · ver referências</small></span>${L.ic('seta')}</button>` : '<p class="am-fvz">Traje ainda não definido para este evento.</p>'}
      <h3 class="am-fsec">Observações</h3>${notas.length ? `<div class="am-fnt">${notas.map(([t, v]) => `<p><b>${esc(t)}</b>${esc(v)}</p>`).join('')}${quando ? `<p class="am-nota">${quando}</p>` : ''}</div>` : '<p class="am-fvz">Sem observações da banda para este evento.</p>'}
      ${noiva.length ? `<button type="button" class="am-fnv" data-a="repertorio" data-id="${o.id}">${L.ic('alerta')}<span><b>${noiva.length} música${noiva.length === 1 ? '' : 's'} com observação da noiva</b><small>${esc(noiva.slice(0, 3).map((m) => m.titulo).join(' · '))}${noiva.length > 3 ? '…' : ''}</small></span>${L.ic('seta')}</button>` : ''}
      <div class="am-fat">${L.atalhos(o).map((x) => `<button type="button" data-a="${x.a}" data-id="${o.id}">${L.ic(x.i)}<span>${x.r === 'Harmonics Live' ? 'Live' : /repert/i.test(x.r) ? 'Repertório' : x.r}</span></button>`).join('')}</div>`;
    L.folha('Detalhes do evento', html, 'am-folha am-ficha');
  }
  // toque no nome ou na data abre a ficha; o atalho "Escala" continua abrindo a escala
  const paraFicha = (h) => String(h).replace(/<h3><button type="button" data-a="escala"/g, '<h3><button type="button" data-a="am-ficha"').replace(/class="am-ld" data-a="escala"/g, 'class="am-ld" data-a="am-ficha"').replace(/aria-label="Abrir escala de /g, 'aria-label="Abrir detalhes de ').replace(/class="am-row" data-a="escala"/g, 'class="am-row" data-a="am-ficha"');
  ['cartao', 'cartaoDia'].forEach((k) => { const f = A[k]; if (typeof f === 'function') A[k] = function (...a) { return paraFicha(f.apply(this, a)); }; });
  // linha da lista da Home: nos alertas de gestão, a ação de cada um ao lado (a permissão já filtrou quem vê)
  const linha0 = A.linha;
  A.linha = function (L, o) {
    const h = paraFicha(linha0.call(this, L, o)); const hl = L.S().hl7; if (!hl || hl.tipo !== 'alerta') return h;
    const ac = hl.id === 'vazia' || hl.id === 'parcial' ? (L.C.montaEscala() ? ['gerir-escala', hl.id === 'vazia' ? 'Montar escala' : 'Completar escala', L.ic('gente')] : ['escala', 'Ver escala', L.ic('gente')]) : hl.id === 'rep' ? ['repertorio', 'Ver repertório', L.ic('nota')] : ['am-ficha', 'Ver detalhes', L.ic('texto')];
    return `<div class="am-rowx">${h}<button type="button" class="am-rowa" data-a="${ac[0]}" data-id="${o.id}">${ac[2]}<span>${ac[1]}</span></button></div>`;
  };

  // ---------- ESCALA COM FOTOS ----------
  function escala(L, id, cg) {
    const o = L.op(L.C.ev(id)); const eq = o.eq; const n = eq.length; const busca = !cg && ponte() && ponte().equipe; const E = cg || (busca ? { lendo: 1 } : {}); const antes = JSON.stringify(eq);
    const eu = L.C.D.membro.nome; const ST = { confirmado: 'Confirmado', recusado: 'Recusado', reserva: 'Reserva' };
    const html = `<p class="f-sub">${esc(o.e.cliente)} · ${o.sem}, ${o.dia} de ${o.mes}, ${o.hora}${o.formacao ? ' · ' + esc(o.formacao) : ''}</p>
      ${n ? `<div class="am-palco2" aria-hidden="true"><span class="am-chao"></span>${eq.map((x, i) => { const t = n === 1 ? 0 : i / (n - 1) - .5; const larg = Math.min(80, 22 + 14 * (n - 1)); const fundo = n > 2 ? 1 - 4 * t * t : 0; return `<span class="am-pp" style="--x:${(50 + t * larg).toFixed(1)}%;--y:${(16 + fundo * 34).toFixed(0)}px;--s:${(1 - fundo * .16).toFixed(2)};--z:${Math.round(10 - fundo * 5)};--i:${i}" data-st="${x.st}">${av(x.nome, x.foto)}<i class="am-pi">${L.ic(L.instr(x.funcao))}</i><small>${esc(x.nome.split(' ')[0])}</small></span>`; }).join('')}</div>
      <ul class="am-eq2">${eq.map((x, i) => `<li${x.nome === eu ? ' data-eu="1"' : ''}>${av(x.nome, x.foto)}<span class="am-eqt"><b>${esc(x.nome)}${x.nome === eu ? ' <em>você</em>' : ''}</b><small>${L.ic(L.instr(x.funcao))}${esc(x.funcao || 'Função a definir')}</small></span><span class="am-eqs" data-st="${x.st}">${ST[x.st] || 'Pendente'}</span>${x.tel ? `<a class="am-eqw" href="#" data-a="wa" data-tel="${esc(x.tel)}" data-id="${o.id}" data-i="${i}" aria-label="Abrir WhatsApp de ${esc(x.nome)}">${L.ic('zap')}</a>` : ''}</li>`).join('')}</ul>`
      : E.lendo ? '<p role="status" class="am-fvz">Buscando a equipe…</p>' : E.erro ? `<p role="alert"><b>${esc(E.erro)}</b></p><button type="button" class="am-b3 am-w" data-a="escala" data-id="${o.id}">Tentar de novo</button>` : '<p class="am-fvz"><b>Sem escala montada até o momento.</b> A escala deste evento ainda não foi definida pela administração.</p>'}
      ${L.C.montaEscala() && !(!n && (E.lendo || E.erro)) ? `<button type="button" class="am-b1 am-w" data-a="gerir-escala" data-id="${o.id}">${L.ic('gente')}${n ? 'Editar escala' : 'Montar escala'}</button>` : ''}`;
    const F = L.$('.folha.am-esc');
    if (cg && F) { [...F.children].slice(1).forEach((x) => x.remove()); F.insertAdjacentHTML('beforeend', html); } else { L.folha('Escala', html, 'am-folha am-esc'); L.$('.folha.am-esc').dataset.ev = id; }
    if (busca) ponte().equipe(id).then((r) => { const f = L.$('.folha.am-esc'); if (f && f.dataset.ev === id && (!n || r.erro || JSON.stringify(L.op(L.C.ev(id)).eq) !== antes)) { if (!r.erro || !L.op(L.C.ev(id)).eq.length) escala(L, id, r); else L.aviso(r.erro); } });
  }

  // ---------- REPERTÓRIO (folha) ----------
  const tocandoId = () => { const p = X().player; return p && p.tocando && p.faixas && p.faixas[p.i] ? p.faixas[p.i].id : ''; };
  const rowDe = (m) => String(m || '').split(':').slice(1).join(':');
  function repertorio(L, id) {
    const e = L.C.ev(id); if (!e) return; const o = L.op(e); let n = 0; const tid = tocandoId(); const p = o.pg.total ? o.pg.feitas / o.pg.total : 0;
    const topo = `<div class="am-rph"><span class="am-anel" style="--p:${p}" aria-hidden="true"></span><p><span><b>${o.pg.feitas} de ${o.pg.total}</b> estudadas</span><small>${esc(o.e.cliente)} · ${o.sem}, ${o.dia} de ${o.mes}</small></p></div>`;
    const html = !o.disp ? `${topo}<p class="am-fvz">O cliente ainda não enviou o repertório deste evento.</p>`
      : `${topo}<div class="am-rpa"><button type="button" class="am-b1" data-a="simula" data-t="Abrir player" data-id="${o.id}">${L.ic('play')}Ouvir em sequência</button><button type="button" class="am-b3" data-a="live" data-id="${o.id}">${L.ic('live')}Live</button><button type="button" class="am-b3" data-a="simula" data-t="Visualizar PDF" data-id="${o.id}">${L.ic('pdf')}PDF</button></div>
      ${(e.repertorio || []).map((s) => `<section class="am-rps"><h3>${icMom(L, s.nome)}<span>${esc(s.nome)}</span><small>${s.ids.filter((m) => L.C.estudada(o.id, m)).length}/${s.ids.length}</small></h3>${s.estilo || s.obs || s.duracao || s.generos || s.artistas ? `<p class="am-rpo">${esc([s.estilo, s.obs, s.duracao && 'Duração ' + s.duracao, s.generos, s.artistas].filter(Boolean).join(' · '))}</p>` : ''}
        <ol class="am-rpl" start="${n + 1}">${s.ids.map((m) => { const x = L.C.mus(m); const ok = L.C.estudada(o.id, m); const on = tid && tid === rowDe(m); n++; return `<li data-ok="${ok}"><span class="am-n">${pad(n)}</span><span class="am-rpt"><button type="button" class="am-rpb" data-a="am-est" data-id="${o.id}" data-m="${m}" aria-label="Estudar ${esc(x.titulo)}: letra, cifra e observações"><b>${esc(x.titulo)}</b><span class="am-rpm" data-m="${m}" aria-hidden="true"></span></button><small>${esc(x.artista || '')}${x.artista ? ' · ' : ''}<span class="am-tom">Tom ${esc(L.C.tom(o.id, m))}</span>${x.quemEntra && x.quemEntra !== '—' ? ' · ' + esc(x.quemEntra) : ''}</small>${x.obsNoiva ? `<details class="am-rpn"><summary>${L.ic('alerta')}Observação da noiva</summary><p>${esc(x.obsNoiva)}</p></details>` : ''}</span>
          <button type="button" class="am-ref" data-a="am-ref" data-id="${o.id}" data-m="${m}" aria-pressed="${!!on}" aria-label="${on ? 'Pausar' : 'Ouvir'} referência de ${esc(x.titulo)}">${L.ic(on ? 'pausa' : 'play')}</button>
          <button type="button" class="f-ck am-ck" data-a="estuda" data-id="${o.id}" data-m="${m}" aria-pressed="${ok}" aria-label="${esc(x.titulo)}: ${ok ? 'estudada' : 'marcar como estudada'}">${L.ic('ok')}</button></li>`; }).join('')}</ol></section>`).join('')}`;
    L.folha('Repertório', html, 'am-folha am-rep');
    if (o.disp && ponte() && ponte().estudo) ponte().estudo(id).then((E) => { const F = L.$('.folha.am-rep'); if (!F || !E || !E.porItem) return; L.$$('.am-rpm', F).forEach((sp) => { const d = E.porItem[rowDe(sp.dataset.m)]; if (!d) return; sp.textContent = [d.letra && 'Letra', d.cifra && 'Cifra'].filter(Boolean).join(' · '); }); });
  }

  // ---------- DRESS CODE: painel de inspiração (paleta salva no Admin → membro, sem passo extra) ----------
  // Cores como tecidos, combinação, regra (obrigatório × inspiração), como compor e os modelos aprovados no Admin.
  // A imagem é ilustrativa e só aparece depois de aprovada; sem imagem, o painel de tecidos e as orientações bastam.
  const FEM = ['Vestido', 'Macacão', 'Saia', 'Conjunto'];
  const lum = (hex) => { const n = parseInt(String(hex).slice(1), 16); const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255; return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255; };
  function traje(L, id) {
    const o = L.op(L.C.ev(id)); const t = o.tr;
    if (!t) { L.folha('Traje', '<p class="am-fvz"><b>Traje ainda não definido.</b> Quando a administração salvar a paleta deste evento, ela aparece aqui sozinha.</p>', 'am-folha am-dc'); return; }
    const imgs = ['masculino', 'feminino'].filter((k) => (t.imagens || {})[k]); const sep = !!(L.S().ok || {})['traje:' + o.id]; const obr = t.tipo === 'obrigatorio';
    const html = `<p class="f-sub">${esc(o.e.cliente)} · ${o.sem}, ${o.dia} de ${o.mes}</p>
      <div class="am-dcq" style="--n:${t.p.cores.length}">${t.p.cores.map((c, i) => `<figure class="am-dct" style="--c:${c[1]};--i:${i}" data-claro="${lum(c[1]) > 0.62}"><span aria-hidden="true"></span><figcaption><b>${esc(c[0])}</b><small>${esc(String(c[1]).toUpperCase())}</small></figcaption></figure>`).join('')}</div>
      <div class="am-dch"><h3>${esc(t.p.nome)}</h3><span class="am-dcr" data-obr="${obr}">${obr ? 'Traje obrigatório' : 'Inspiração'}</span></div>
      <p class="am-dcx">${obr ? 'Use estas cores. As peças podem variar dentro da paleta.' : 'Referência para a equipe combinar; escolha peças dentro da paleta.'}</p>
      ${t.instrucoes ? `<blockquote class="am-dci">${esc(t.instrucoes)}</blockquote>` : ''}
      ${imgs.length ? `<div class="am-dcg" role="list" aria-label="Modelos de referência">${imgs.map((k) => `<figure role="listitem"><button type="button" data-a="am-dc-z" data-k="${k}" data-id="${o.id}" aria-label="Ampliar modelo ${k}"><img src="${esc(t.imagens[k])}" alt="Modelo ${k} na paleta ${esc(t.p.nome)}" loading="lazy" decoding="async" onerror="this.closest('figure').remove()"></button><figcaption>${k === 'masculino' ? 'Masculino' : 'Feminino'} · ilustrativo</figcaption></figure>`).join('')}</div>` : ''}
      <div class="am-dcc">
        <section><h4>${ic2('lista')}Masculino</h4><ul>${((t.p.m || []).length ? t.p.m : ['Peças dentro da paleta']).map((x) => `<li>${esc(x)}</li>`).join('')}</ul></section>
        <section><h4>${ic2('flor')}Feminino</h4><p>${esc(t.p.nota || 'Livre dentro da paleta, sem divisão fixa das cores.')}</p><ul class="am-dcf">${FEM.map((x) => `<li>${x}</li>`).join('')}</ul></section>
      </div>
      <p class="am-nota">${imgs.length ? 'Modelos ilustrativos aprovados pela administração: a regra é a paleta e as orientações acima.' : 'Os modelos visuais aparecem aqui assim que a administração aprovar.'}</p>
      <button type="button" class="am-b1 am-w" data-a="traje-ok" data-id="${o.id}" aria-pressed="${sep}">${L.ic('ok')}${sep ? 'Traje separado' : 'Já separei o traje'}</button>`;
    L.folha('Traje', html, 'am-folha am-dc'); L.$('.folha.am-dc').dataset.ev = id;
  }

  // ---------- CENTRAL DE ESTUDO (letra, cifra, observações e tom: o mesmo acervo do Harmonics Live) ----------
  const TIPOS = [['letra', 'Letra'], ['cifra', 'Cifra'], ['notas', 'Observações']];
  const ls = { get: (k) => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* sem armazenamento */ } } };
  const ss = { get: (k) => { try { return sessionStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { if (v == null) sessionStorage.removeItem(k); else sessionStorage.setItem(k, v); } catch { /* sem armazenamento */ } } };
  const uidDe = (L) => String((L.C.D.membro && (L.C.D.membro.id || L.C.D.membro.nome)) || 'eu');
  const chPos = (id, item, t) => `hx-est-pos:${id}:${item}:${t}`;
  const chRasc = (L, id, item, t) => `hx-est-rasc:${uidDe(L)}:${id}:${item}:${t}`;
  const fonte = () => Math.min(30, Math.max(16, Number(ls.get('hx-est-fonte')) || 21));
  const ESTADO = { E: null, ed: false, msg: '', tomEd: false, imersivo: ls.get('hx-est-imersivo') === '1' };
  // Rolagem automática: contínua (rAF, posição fracionária), velocidade do músico guardada; toque manual pausa durante o gesto
  // e retoma da posição nova com a mesma velocidade. Ligada/desligada vale só nesta sessão de estudo.
  const ROL = { on: false, raf: 0, f: null, t0: 0, toque: false, ate: 0 };
  const vel = () => Math.min(10, Math.max(1, Number(ls.get('hx-est-vel')) || 3));
  const pxs = () => 6 + vel() * 5;
  const txAtual = () => document.querySelector('.folha.am-est .am-est-tx');
  function rolUi() { const b = document.querySelector('.am-esrolb'); if (!b) return; b.setAttribute('aria-pressed', String(ROL.on)); b.innerHTML = ic2(ROL.on ? 'pausa' : 'rola') + `<span>${ROL.on ? 'Pausar' : 'Rolar'}</span>`; b.setAttribute('aria-label', ROL.on ? 'Pausar rolagem automática' : 'Iniciar rolagem automática'); const o = document.querySelector('.am-esvel output'); if (o) o.textContent = String(vel()); }
  function paraRol() { ROL.on = false; if (ROL.raf) cancelAnimationFrame(ROL.raf); ROL.raf = 0; ROL.f = null; ROL.t0 = 0; rolUi(); }
  function passoRol(ts) {
    ROL.raf = 0; if (!ROL.on) return; const tx = txAtual(); if (!tx) { paraRol(); return; }
    const dt = ROL.t0 ? Math.min(64, ts - ROL.t0) : 0; ROL.t0 = ts;
    if (ROL.toque || ts < ROL.ate) ROL.f = null;
    else {
      if (ROL.f == null || Math.abs(tx.scrollTop - ROL.f) > 2) ROL.f = tx.scrollTop; // mexeu à mão: segue de onde parou
      ROL.f += (pxs() * dt) / 1000; const max = tx.scrollHeight - tx.clientHeight;
      if (ROL.f >= max - 0.5) { tx.scrollTo({ top: max, behavior: 'instant' }); paraRol(); return; }
      tx.scrollTo({ top: ROL.f, behavior: 'instant' });
    }
    ROL.raf = requestAnimationFrame(passoRol);
  }
  function ligaRol() { const tx = txAtual(); if (!tx || tx.scrollHeight - tx.clientHeight < 4) return false; ROL.on = true; ROL.f = null; ROL.t0 = 0; rolUi(); if (!ROL.raf) ROL.raf = requestAnimationFrame(passoRol); return true; }
  const gestoIni = (ev) => { if (ROL.on && ev.target && ev.target.closest && ev.target.closest('.am-est-tx')) ROL.toque = true; };
  const gestoFim = () => { if (ROL.toque) { ROL.toque = false; ROL.ate = performance.now() + 600; } };
  document.addEventListener('touchstart', gestoIni, { passive: true, capture: true }); document.addEventListener('pointerdown', gestoIni, true);
  document.addEventListener('touchend', gestoFim, { passive: true, capture: true }); document.addEventListener('touchcancel', gestoFim, { passive: true, capture: true }); document.addEventListener('pointerup', gestoFim, true);
  document.addEventListener('wheel', (ev) => { if (ROL.on && ev.target && ev.target.closest && ev.target.closest('.am-est-tx')) ROL.ate = performance.now() + 700; }, { passive: true, capture: true });
  // Tela cheia: os controles de baixo somem sozinhos depois de alguns segundos sem toque e voltam a qualquer toque; também dá para ocultar à mão.
  const OC = { tm: 0 };
  const folhaI = () => document.querySelector('.folha.am-est.am-esi');
  function agendaOc() { clearTimeout(OC.tm); OC.tm = setTimeout(autoOc, 3500); }
  function autoOc() { const F = folhaI(); if (!F || F.hasAttribute('data-oculto') || ESTADO.ed || ESTADO.tomEd || !F.querySelector('.am-est-tx')) return; const a = document.activeElement; if (a && a.closest && a.closest('.am-esctl') && a.matches(':focus-visible')) { agendaOc(); return; } F.setAttribute('data-oculto', 'auto'); }
  function mostraCtl() { const F = folhaI(); if (!F) return; const tinha = F.hasAttribute('data-oculto'); F.removeAttribute('data-oculto'); agendaOc(); return tinha; }
  const toqueImersivo = (ev) => { const F = folhaI(); if (!F || !F.contains(ev.target)) return; mostraCtl(); };
  document.addEventListener('pointerdown', toqueImersivo, true); document.addEventListener('keydown', (ev) => { if (ev.key !== 'Escape') toqueImersivo(ev); }, true);
  document.addEventListener('focusin', (ev) => { if (ev.target && ev.target.closest && ev.target.closest('.folha.am-esi .am-esctl')) mostraCtl(); }, true);
  function corpo(t, txt) {
    if (!txt) return '';
    if (t === 'cifra') return `<pre class="am-est-cf">${esc(txt)}</pre>`;
    return txt.split(/\n{2,}/).map((bl) => `<p>${bl.split('\n').map(esc).join('<br>')}</p>`).join('');
  }
  async function estudo(L, id, m, t, recarrega) {
    const e = L.C.ev(id); if (!e) return; const o = L.op(e); const lista = (e.repertorio || []).flatMap((sx) => sx.ids.map((x) => ({ m: x, sec: sx.nome })));
    const k = Math.max(0, lista.findIndex((x) => x.m === m)); const x = L.C.mus(m); const item = rowDe(m);
    t = t || ls.get('hx-est-tipo') || 'letra'; if (!TIPOS.some((y) => y[0] === t)) t = 'letra'; ls.set('hx-est-tipo', t);
    const F0 = L.$('.folha.am-est'); const mesma = F0 && F0.dataset.m === m && F0.dataset.ev === id;
    if (!mesma) { ESTADO.ed = false; ESTADO.tomEd = false; ESTADO.msg = ''; }
    const desenha = (E) => {
      const d = (E && E.porItem && E.porItem[item]) || { letra: '', cifra: '', notas: '', tom: '' };
      const notas = [d.notas, x.obsNoiva && 'Observação da noiva: ' + x.obsNoiva].filter(Boolean).join('\n\n');
      const txt = t === 'letra' ? d.letra : t === 'cifra' ? d.cifra : notas; const pode = !!(E && E.pode); const ok = L.C.estudada(id, m);
      const rasc = ss.get(chRasc(L, id, item, t)); const edTexto = rasc != null ? rasc : (t === 'notas' ? d.notas : txt);
      const ant = lista[k - 1]; const prox = lista[k + 1]; const tom = L.C.tom(id, m);
      const imer = ESTADO.imersivo; const rotT = t === 'letra' ? 'Letra' : t === 'cifra' ? 'Cifra' : 'Observações';
      const tocando = tocandoId() === item;
      const ferramentas = `<div class="am-estools">${t !== 'notas' || txt ? `<div class="am-esz" role="group" aria-label="Tamanho do texto"><button type="button" data-a="am-est-f" data-d="-2" aria-label="Diminuir texto">A−</button><button type="button" data-a="am-est-f" data-d="2" aria-label="Aumentar texto">A+</button></div>` : ''}${txt && !ESTADO.ed && t !== 'notas' ? `<div class="am-esrol am-esvel" role="group" aria-label="Rolagem automática"><button type="button" class="am-esrolb" data-a="am-est-rol" aria-pressed="${ROL.on}" aria-label="${ROL.on ? 'Pausar rolagem automática' : 'Iniciar rolagem automática'}">${ic2(ROL.on ? 'pausa' : 'rola')}<span>${ROL.on ? 'Pausar' : 'Rolar'}</span></button><button type="button" data-a="am-est-vel" data-d="-1" aria-label="Rolar mais devagar">−</button><output aria-live="polite" title="Velocidade da rolagem">${vel()}</output><button type="button" data-a="am-est-vel" data-d="1" aria-label="Rolar mais rápido">+</button></div>` : ''}${pode && !ESTADO.ed ? `<button type="button" class="am-b3" data-a="am-est-ed" data-id="${id}" data-m="${m}" data-t="${t}">${ic2('lapis')}${txt && t !== 'notas' ? 'Editar' : (t === 'notas' ? (d.notas ? 'Editar' : 'Escrever') : 'Cadastrar')}</button>` : ''}${rasc != null && !ESTADO.ed ? '<span class="am-estav">Rascunho não salvo</span>' : ''}</div>`;
      const html = `<div class="am-est" data-tipo="${t}" data-imersivo="${imer}" style="--fs:${fonte()}px">
        <div class="am-esbar">${imer ? `<span class="am-esbar-t"><b>${esc(x.titulo)}</b><small>${pad(k + 1)} · ${esc(lista[k] ? lista[k].sec : '')}${x.artista ? ' · ' + esc(x.artista) : ''}</small></span>` : `<button type="button" class="am-esv" data-a="repertorio" data-id="${id}">${ic2('volta')}Repertório</button>`}
          ${imer ? `<button type="button" class="am-esoc" data-a="am-est-oculta" aria-label="Ocultar controles">${ic2('desce')}<span>Ocultar</span></button>` : ''}<button type="button" class="am-esx" data-a="am-est-imersivo" data-id="${id}" data-m="${m}" aria-pressed="${imer}" aria-label="${imer ? 'Sair da tela cheia' : 'Estudar em tela cheia'}">${ic2(imer ? 'reduz' : 'expande')}<span>${imer ? 'Sair' : 'Tela cheia'}</span></button></div>
        ${imer ? '' : `<header class="am-esh"><div class="am-esh-t"><small>${pad(k + 1)} · ${esc(lista[k] ? lista[k].sec : '')}</small><h3>${esc(x.titulo)}</h3>${x.artista ? `<p>${esc(x.artista)}</p>` : ''}</div>
          <button type="button" class="am-estom" data-a="am-est-tom" data-id="${id}" data-m="${m}" aria-expanded="${ESTADO.tomEd}" aria-label="Tom ${esc(tom)}: alterar"><small>Tom</small><b>${esc(tom)}</b></button></header>`}
        ${ESTADO.tomEd ? `<form class="am-tomf" data-a="am-est-tom-ok" data-id="${id}" data-m="${m}"><label for="am-tom-in">Novo tom</label><input id="am-tom-in" name="tom" value="${esc(tom === '—' ? '' : tom)}" maxlength="12" autocomplete="off" autocapitalize="characters" placeholder="Ex.: G, Bb, F#m"><button type="submit" class="am-b1">Salvar tom</button></form>` : ''}
        <div class="am-estt" role="tablist" aria-label="Material de estudo">${TIPOS.map(([v, r]) => `<button type="button" role="tab" data-a="am-est-t" data-t="${v}" data-id="${id}" data-m="${m}" aria-selected="${v === t}">${r}${(v === 'letra' && d.letra) || (v === 'cifra' && d.cifra) || (v === 'notas' && notas) ? '<i aria-hidden="true"></i>' : ''}</button>`).join('')}${imer ? `<button type="button" class="am-estom am-estom-s" data-a="am-est-tom" data-id="${id}" data-m="${m}" aria-expanded="${ESTADO.tomEd}" aria-label="Tom ${esc(tom)}: alterar"><small>Tom</small><b>${esc(tom)}</b></button>` : ''}</div>
        ${E && !E.erro ? ferramentas : ''}
        ${E && E.offline ? '<p class="am-estav" role="status">Sem conexão: mostrando a cópia guardada neste aparelho.</p>' : ''}${E && E.aviso ? `<p class="am-estav" role="status">${esc(E.aviso)}</p>` : ''}
        ${!E ? '<p class="am-fvz" role="status">Buscando letra e cifra…</p>' : E.erro ? `<p class="am-fvz" role="alert"><b>${esc(E.erro)}</b></p><button type="button" class="am-b3 am-w" data-a="am-est" data-id="${id}" data-m="${m}" data-f="1">Tentar de novo</button>`
          : ESTADO.ed ? `<form class="am-esf" data-a="am-est-ok" data-id="${id}" data-m="${m}" data-t="${t}"><label for="am-est-in">${rotT} (o Live usa esta versão)</label><textarea id="am-est-in" name="txt" maxlength="30000" spellcheck="${t === 'letra'}" rows="12">${esc(edTexto || '')}</textarea>${ESTADO.msg ? `<p class="am-estav" role="alert">${esc(ESTADO.msg)}</p>` : ''}<div class="am-esa"><button type="submit" class="am-b1">Salvar</button><button type="button" class="am-b3" data-a="am-est-x" data-id="${id}" data-m="${m}" data-t="${t}">Cancelar</button></div></form>`
          : `<div class="am-est-tx" tabindex="0" role="tabpanel" aria-label="${rotT}">${txt ? corpo(t, txt) : `<p class="am-est-vz">${t === 'notas' ? 'Sem observações para esta música.' : `Ainda sem ${t === 'letra' ? 'letra' : 'cifra'} cadastrada.`}${pode ? ' Toque em “Cadastrar” para escrever ou colar.' : ' Quem conduz o Live pode cadastrar; ela aparece aqui e no Live.'}</p>`}</div>`}
        <div class="am-esctl" role="group" aria-label="Controles do estudo">
          <button type="button" class="am-esnav" data-a="am-est" data-id="${id}" data-m="${ant ? ant.m : m}" ${ant ? '' : 'disabled'} aria-label="${ant ? 'Música anterior: ' + esc(L.C.mus(ant.m).titulo) : 'Primeira música'}">${L.ic('ant')}</button>
          <button type="button" class="am-ref am-esplay" data-a="am-ref" data-id="${id}" data-m="${m}" aria-pressed="${tocando}" aria-label="Ouvir ou pausar a referência">${L.ic(tocando ? 'pausa' : 'play')}</button>
          <button type="button" class="am-esnav" data-a="am-est" data-id="${id}" data-m="${prox ? prox.m : m}" ${prox ? '' : 'disabled'} aria-label="${prox ? 'Próxima música: ' + esc(L.C.mus(prox.m).titulo) : 'Última música'}">${L.ic('prox')}</button>
          <button type="button" class="am-estok" data-a="estuda" data-id="${id}" data-m="${m}" aria-pressed="${ok}">${L.ic('ok')}<span>${ok ? 'Estudada' : 'Estudar'}</span></button>
        </div>
        ${imer ? `<button type="button" class="am-esmostra" data-a="am-est-mostra" aria-label="Mostrar controles">${ic2('sobe')}</button>` : ''}
        ${prox && !imer ? `<p class="am-esprox">A seguir: <b>${esc(L.C.mus(prox.m).titulo)}</b></p>` : ''}
      </div>`;
      const F = L.$('.folha.am-est');
      if (F && F.dataset.ev === id) { [...F.children].slice(1).forEach((y) => y.remove()); F.insertAdjacentHTML('beforeend', html); }
      else { L.folha('Estudo', html, 'am-folha am-estf'); const G = L.$('.folha.am-estf'); G.classList.add('am-est'); G.dataset.ev = id; }
      const G = L.$('.folha.am-est'); G.dataset.m = m; G.dataset.t = t; G.classList.toggle('am-esi', !!ESTADO.imersivo); document.documentElement.toggleAttribute('data-hx-imersivo', !!ESTADO.imersivo); if (!ESTADO.imersivo || ESTADO.ed || ESTADO.tomEd) { G.removeAttribute('data-oculto'); clearTimeout(OC.tm); } else if (!G.hasAttribute('data-oculto')) agendaOc();
      const tx = L.$('.am-est-tx', G); if (tx) { const pos = Number(ls.get(chPos(id, item, t))) || 0; tx.scrollTop = pos; let r = 0; tx.addEventListener('scroll', () => { if (r) return; r = setTimeout(() => { r = 0; ls.set(chPos(id, item, t), String(Math.round(tx.scrollTop))); }, 250); }, { passive: true }); }
      const cf = tx && L.$('.am-est-cf', tx); if (cf) { cf.style.fontSize = ''; let fs = parseFloat(getComputedStyle(cf).fontSize); for (let i = 0; i < 12 && cf.scrollWidth > cf.clientWidth + 1 && fs > 12; i++) { fs -= 1; cf.style.fontSize = fs + 'px'; } }
      const ta = L.$('#am-est-in', G); if (ta) { ta.addEventListener('input', () => ss.set(chRasc(L, id, item, t), ta.value)); }
    };
    if (ESTADO.E && ESTADO.E.id === id && !recarrega) desenha(ESTADO.E.r); else desenha(null);
    if (!ponte() || !ponte().estudo) { desenha({ erro: 'Indisponível nesta tela.' }); return; }
    const r = await ponte().estudo(id, recarrega); ESTADO.E = { id, r }; const F = L.$('.folha.am-est'); if (F && F.dataset.m === m) desenha(r);
  }

  // ---------- PLAYER: a tela e o minibar são o player único do app (components/membro/player/PlayerHarmonics.jsx),
  // o mesmo do Harmonics Live. Aqui só: respiro da lista quando o minibar aparece e a marca da música tocando.
  function player() {
    const L = window.LAB && window.LAB.L; const app = L && L.$('#app'); if (!app) return; const p = X().player || {};
    app.toggleAttribute('data-mb', !!(!p.aberto && p.mini && p.faixas && p.faixas.length));
    // ícones de referência nas listas acompanham o player real
    const tid = tocandoId(); L.$$('.am-ref', app).forEach((b) => { const on = !!tid && tid === rowDe(b.dataset.m); if (b.getAttribute('aria-pressed') !== String(on)) { b.setAttribute('aria-pressed', on); b.innerHTML = L.ic(on ? 'pausa' : 'play'); } });
  }

  // ---------- PERFIL ----------
  const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
  const MESF = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
  const fotoBloco = (L, m) => { const f = X().foto || {}; const rm = L.S().amFotoRm;
    return `<span class="am-pav">${av(m.nome, f.src, 'am-av-g')}${f.elegivel ? `<label class="am-pcam" for="am-foto-in" aria-label="${f.src ? 'Alterar' : 'Adicionar'} foto de perfil">${ic2('camera')}</label><input id="am-foto-in" class="so" type="file" accept="image/*,.heic,.heif"${f.ocupado ? ' disabled' : ''}>` : ''}</span>
      <p class="am-pmsg" role="status">${f.ocupado ? 'Atualizando a foto…' : esc(f.msg || '')}</p>${f.elegivel && f.src && !f.ocupado ? (rm ? `<p class="am-prm"><span>Remover a foto?</span><button type="button" class="am-b3" data-a="am-foto-rm">Remover</button><button type="button" class="am-b3" data-a="am-foto-nao">Cancelar</button></p>` : `<button type="button" class="am-plink" data-a="am-foto-sim">${ic2('lixo')}Remover foto</button>`) : ''}`; };
  const card = (ic, tit, sub, corpo, aberto) => `<details class="am-pc"${aberto ? ' open' : ''}><summary><span class="am-fic" aria-hidden="true">${ic}</span><span><b>${tit}</b><small>${sub}</small></span></summary><div class="am-pcb">${corpo}</div></details>`;
  const info = (r, v) => `<div><dt>${r}</dt><dd>${esc(v || '—')}</dd></div>`;
  A.perfil = function (L, M) {
    const m = M.m; const mx = Math.max(...M.traj, 1); const sel = L.S().amTec != null ? L.S().amTec : L.C.agora().getMonth(); const tema = L.S().amTema || 'sistema';
    const hm2 = M.hist.filter((x) => +x.d.split('/')[1] === sel + 1); const lim = L.S().amHist || 12;
    const grupos = []; M.hist.slice(0, lim).forEach((x) => { const [, mm, aa] = x.d.split('/'); const k = (aa || '') + '-' + mm; let g = grupos[grupos.length - 1]; if (!g || g.k !== k) grupos.push(g = { k, rot: MESF[+mm - 1] + (aa ? ' ' + aa : ''), l: [] }); g.l.push(x); });
    return `<div class="am-pad">${A.topo(L, 'Perfil')}
      <section class="am-pid">${fotoBloco(L, m)}<div class="am-pidt"><h1>${esc(m.nome)}</h1><p>${esc(m.funcao || 'Membro da equipe')}${m.desde ? ' · desde ' + esc(m.desde) : ''}</p>${m.instrumentos && m.instrumentos !== m.funcao ? `<p class="am-pchips">${String(m.instrumentos).split(/[,;/]/).map((x) => x.trim()).filter(Boolean).slice(0, 4).map((x) => `<span>${L.ic(L.instr(x))}${esc(x)}</span>`).join('')}</p>` : ''}</div></section>
      <div class="am-pmet"><button type="button" data-a="am-p-hist"><b data-conta>${M.ind.ant}</b><span>Anteriores</span></button><button type="button" data-a="aba" data-t="escalas"><b data-conta>${M.ind.prox}</b><span>Próximos</span></button><button type="button" data-a="aba" data-t="repertorios"><b data-conta>${M.ind.estudar}</b><span>Para estudar</span></button></div>
      <section class="am-sec"><h2 class="am-h2">Minha trajetória em ${M.ano}</h2>${[0, 6].map((o) => `<div class="am-tec" role="group" aria-label="Eventos de ${MESES[o]} a ${MESES[o + 5]}">${M.traj.slice(o, o + 6).map((v, j) => { const i = o + j; return `<button type="button" data-a="am-tec" data-i="${i}" aria-pressed="${i === sel}" style="--v:${v / mx}" aria-label="${MESES[i]}: ${v} evento${v === 1 ? '' : 's'}"><i aria-hidden="true"></i><b>${v}</b><small>${MESES[i]}</small></button>`; }).join('')}<span class="am-pretas" aria-hidden="true">${[0, 1, 3, 4].map((k) => `<i style="--i:${k}"></i>`).join('')}</span></div>`).join('')}
        <div class="am-ptm" aria-live="polite"><p><b>${MESF[sel]}</b><span>${M.traj[sel]} evento${M.traj[sel] === 1 ? '' : 's'}</span></p>${hm2.length ? `<ul>${hm2.map((x) => `<li><span class="am-pdd">${esc(x.d.slice(0, 5))}</span>${esc(x.n)}</li>`).join('')}</ul>` : '<p class="am-nota">Nenhum evento anterior neste mês.</p>'}</div>
        <p class="am-nota">Escalas confirmadas em datas anteriores; não comprova presença.</p></section>
      <section class="am-sec" id="am-p-hist"><h2 class="am-h2">Histórico de participações</h2>${M.hist.length ? `${grupos.map((g) => `<details class="am-phg"${g === grupos[0] ? ' open' : ''}><summary><b>${esc(g.rot)}</b><span>${g.l.length}</span></summary><ul>${g.l.map((x) => `<li><span class="am-pdd">${esc(x.d.slice(0, 5))}</span>${esc(x.n)}</li>`).join('')}</ul></details>`).join('')}${M.hist.length > lim ? `<button type="button" class="am-b3 am-w" data-a="am-p-mais">Mostrar mais (${M.hist.length - lim})</button>` : ''}` : '<p class="am-nota">Nenhuma participação anterior registrada.</p>'}</section>
      <section class="am-sec"><h2 class="am-h2">Minha conta</h2>
        ${card(L.ic('eu'), 'Dados pessoais', 'Informações do cadastro', `<dl class="am-dl">${info('Nome', m.nome)}${info('E-mail', m.email)}${info('WhatsApp', m.whats)}</dl><p class="am-nota">Informações sincronizadas com o cadastro central.</p>`)}
        ${card(L.ic('nota'), 'Perfil musical', 'Função registrada na equipe', `<dl class="am-dl">${info('Função', m.funcao || 'Membro')}${m.instrumentos && m.instrumentos !== m.funcao ? info('Instrumentos', m.instrumentos) : ''}</dl><p class="am-nota">Informações sincronizadas com o cadastro central.</p>`)}
        ${card(ic2('agenda'), 'Meus compromissos', 'Agenda, convites e repertórios', `<div class="am-pcg"><button type="button" class="am-b3" data-a="aba" data-t="escalas">${L.ic('cal')}Agenda</button><button type="button" class="am-b3" data-a="aba" data-t="pendentes">${L.ic('sino')}Solicitações</button><button type="button" class="am-b3" data-a="aba" data-t="repertorios">${L.ic('nota')}Repertórios</button></div>`)}
        ${card(L.ic('cal'), 'Minha disponibilidade', M.bloq.length ? M.bloq.length + ' bloqueio' + (M.bloq.length === 1 ? '' : 's') : 'Bloquear datas ou períodos', `${M.bloq.length ? `<ul class="am-hist">${M.bloq.map(([a, z], i) => `<li><b>${a.split('-').reverse().join('/')}${z ? ' a ' + z.split('-').reverse().join('/') : ''}</b><button type="button" class="am-b3" data-a="bloq-sai" data-i="${i}">Liberar</button></li>`).join('')}</ul>` : '<p class="am-nota">Nenhuma data bloqueada.</p>'}<button type="button" class="am-b3 am-w" data-a="bloq-add">Bloquear data/período</button>`)}
        ${card(ic2('escudo'), 'Segurança e acesso', 'Conta vinculada ao login Harmonics', `<dl class="am-dl">${info('E-mail da conta', m.email)}</dl><p class="am-nota">A foto só pode ser alterada pelo titular do contato autenticado.</p>`)}
        ${card(L.ic('grade'), 'Preferências', 'Tema e movimento', `<div class="am-seg" role="radiogroup" aria-label="Tema">${[['sistema', 'Sistema'], ['escuro', 'Escuro'], ['claro', 'Claro']].map(([k, r]) => `<button type="button" role="radio" data-a="am-tema" data-k="${k}" aria-checked="${tema === k}">${r}</button>`).join('')}</div><p class="am-nota">Movimento: segue o ajuste "Reduzir movimento" do iPhone.</p>`)}
      </section>
      ${m.suporte ? `<a class="am-sup" href="${esc(m.suporte)}" target="_blank" rel="noopener noreferrer">${L.ic('zap')}<span><b>Falar com o suporte</b><small>WhatsApp da equipe Harmonics</small></span>${L.ic('seta')}</a>` : ''}
      <button type="button" class="am-sair" data-a="sair">${L.ic('sair')}Sair da conta</button></div>`;
  };

  // ---------- ações ----------
  const acao0 = A.acao;
  A.acao = (k, a, L) => {
    const id = a.dataset.id;
    if (k === 'am-ficha') { ficha(L, id); return true; }
    if (k === 'escala') { escala(L, id); return true; }
    if (k === 'repertorio') { repertorio(L, id); return true; }
    if (k === 'am-ref') { // referência real (o player do app); a marca da lista segue o player
      const on = tocandoId() === rowDe(a.dataset.m); a.dataset.liga = on ? '' : '1';
      if (ponte()) ponte().trata('am-ref2', a, L); L.C.set({ amRef: on ? null : { id, m: a.dataset.m } }); return true;
    }
    if (k === 'am-dc-z') { const t = L.op(L.C.ev(id)).tr; const src = t && t.imagens && t.imagens[a.dataset.k]; if (!src) return true; const z = document.createElement('div'); z.className = 'am-dcz'; z.setAttribute('role', 'dialog'); z.setAttribute('aria-modal', 'true'); z.setAttribute('aria-label', 'Modelo ampliado'); z.innerHTML = `<img src="${esc(src)}" alt="Modelo ${esc(a.dataset.k)} ampliado"><button type="button" class="fx" data-a="am-dc-zx" aria-label="Fechar">${L.ic('x')}</button>`; L.$('#app').appendChild(z); L.$('[data-a="am-dc-zx"]', z).focus(); return true; }
    if (k === 'am-dc-zx') { const z = L.$('.am-dcz'); if (z) z.remove(); const b = L.$('.am-dcg button'); b && b.focus({ preventScroll: true }); return true; }
    if (k === 'am-est') { if (L.$('.folha.am-est') && L.$('.folha.am-est').dataset.m !== a.dataset.m) paraRol(); void estudo(L, id, a.dataset.m, null, a.dataset.f === '1'); return true; }
    if (k === 'am-est-rol') { if (ROL.on) paraRol(); else if (!ligaRol()) L.aviso('O texto inteiro já cabe na tela.'); return true; }
    if (k === 'am-est-vel') { ls.set('hx-est-vel', String(Math.min(10, Math.max(1, vel() + Number(a.dataset.d || 0))))); rolUi(); return true; }
    if (k === 'am-est-oculta') { const F = folhaI(); if (F) { clearTimeout(OC.tm); F.setAttribute('data-oculto', 'manual'); const m = L.$('.am-esmostra', F); m && m.focus({ preventScroll: true }); } return true; }
    if (k === 'am-est-mostra') { mostraCtl(); const b = L.$('.folha.am-esi .am-esctl .am-esplay'); b && b.focus({ preventScroll: true }); return true; }
    if (k === 'am-est-imersivo') { ESTADO.imersivo = !ESTADO.imersivo; ls.set('hx-est-imersivo', ESTADO.imersivo ? '1' : '0'); void estudo(L, id, a.dataset.m).then(() => { const b = L.$('.am-esx'); b && b.focus({ preventScroll: true }); }); return true; }
    if (k === 'am-est-t') { paraRol(); void estudo(L, id, a.dataset.m, a.dataset.t); return true; }
    if (k === 'am-est-f') { ls.set('hx-est-fonte', String(fonte() + Number(a.dataset.d || 0))); const F = L.$('.folha.am-est'); if (F) void estudo(L, F.dataset.ev, F.dataset.m, F.dataset.t); return true; }
    if (k === 'am-est-ed') { paraRol(); ESTADO.ed = true; ESTADO.msg = ''; void estudo(L, id, a.dataset.m, a.dataset.t).then(() => { const t = L.$('#am-est-in'); t && t.focus(); }); return true; }
    if (k === 'am-est-x') { ESTADO.ed = false; ESTADO.msg = ''; ss.set(chRasc(L, id, rowDe(a.dataset.m), a.dataset.t), null); void estudo(L, id, a.dataset.m, a.dataset.t); return true; }
    if (k === 'am-est-tom') { ESTADO.tomEd = !ESTADO.tomEd; void estudo(L, id, a.dataset.m).then(() => { const t = L.$('#am-tom-in'); t && t.focus(); }); return true; }
    if (k === 'estuda' && L.$('.folha.am-est')) { L.C.marcarEstudada(id, a.dataset.m); L.atualiza(); void estudo(L, id, a.dataset.m).then(() => { const b = L.$('.am-estok'); b && b.focus({ preventScroll: true }); }); return true; }
    if (k === 'am-ref-x') { if (ponte()) ponte().trata('am-ref-x', a, L); L.C.set({ amRef: null }); return true; }
    if (k === 'am-foto-sim' || k === 'am-foto-nao') { L.C.set({ amFotoRm: k === 'am-foto-sim' }); reFoto(L); const b = L.$(k === 'am-foto-sim' ? '.am-prm .am-b3' : '.am-plink'); b && b.focus({ preventScroll: true }); return true; }
    if (k === 'am-foto-rm') { L.C.set({ amFotoRm: false }); return false; } // a ponte remove de verdade
    if (k === 'am-p-mais') { L.C.set({ amHist: (L.S().amHist || 12) + 12 }); const s = L.$('.aba[data-aba="perfil"]'); const top = s.scrollTop; L.render('perfil'); s.scrollTop = top; return true; }
    if (k === 'am-p-hist') { const s = L.$('.aba[data-aba="perfil"]'); const t = L.$('#am-p-hist', s); t && s.scrollTo({ top: t.offsetTop - 12, behavior: L.reduz() ? 'auto' : 'smooth' }); return true; }
    return acao0(k, a, L);
  };
  function reFoto(L) { const s = L.$('.aba[data-aba="perfil"]'); const b = s && L.$('.am-pid', s); if (!b) return; const pav = L.$('.am-pav', b); if (!pav) return; const tmp = document.createElement('div'); tmp.innerHTML = fotoBloco(L, L.C.D.membro); [...b.children].filter((x) => x !== L.$('.am-pidt', b)).forEach((x) => x.remove()); b.prepend(...tmp.childNodes); }
  // Tela cheia do estudo: Esc sai primeiro da tela cheia; ao fechar a folha, o minibar volta.
  const semImersivo = () => setTimeout(() => { if (!document.querySelector('.folha.am-esi')) document.documentElement.removeAttribute('data-hx-imersivo'); }, 0);
  document.addEventListener('click', semImersivo, true);
  document.addEventListener('keydown', (ev) => {
    if (ev.key === 'Escape' && document.querySelector('.folha.am-esi') && !(ev.target && ev.target.matches && ev.target.matches('textarea,input'))) {
      ev.preventDefault(); ev.stopImmediatePropagation(); const b = document.querySelector('.am-esx'); if (b) b.click(); return;
    }
    semImersivo();
  }, true);
  document.addEventListener('submit', (ev) => {
    const f = ev.target; if (!f || !f.matches || !f.matches('.am-esf, .am-tomf')) return; ev.preventDefault();
    const L = window.LAB && window.LAB.L; if (!L || !ponte()) return; const id = f.dataset.id; const m = f.dataset.m; const item = rowDe(m); const bt = f.querySelector('[type=submit]'); if (bt) { bt.disabled = true; bt.textContent = 'Salvando…'; }
    if (f.matches('.am-tomf')) { ponte().tom(item, f.elements.tom.value.trim()).then((r) => { if (r && r.erro) { L.aviso(r.erro); if (bt) { bt.disabled = false; bt.textContent = 'Salvar tom'; } return; } ESTADO.tomEd = false; L.aviso('Tom salvo. O Live e o repertório já mostram o novo tom.'); setTimeout(() => void estudo(L, id, m), 60); }); return; }
    const t = f.dataset.t; const txt = f.elements.txt.value;
    ponte().estudoSalva(id, item, t, txt).then((r) => {
      if (r && r.erro) { ESTADO.msg = r.erro; ss.set(chRasc(L, id, item, t), txt); void estudo(L, id, m, t).then(() => { const x = L.$('#am-est-in'); x && x.focus(); }); return; }
      ESTADO.ed = false; ESTADO.msg = ''; ss.set(chRasc(L, id, item, t), null); ESTADO.E = { id, r }; L.aviso('Salvo. O Harmonics Live já usa esta versão.'); void estudo(L, id, m, t);
    });
  });
  document.addEventListener('change', (ev) => { const t = ev.target; if (!t || t.id !== 'am-foto-in' || !t.files || !t.files[0]) return; const f = t.files[0]; t.value = ''; if (ponte() && ponte().fotoEscolhe) ponte().fotoEscolhe(f); });
  let fotoAntes = '';
  addEventListener('am-extra', () => { const L = window.LAB && window.LAB.L; if (!L || !L.$('#app')) return; player(); const f = JSON.stringify(X().foto || {}); if (f !== fotoAntes) { fotoAntes = f; reFoto(L); } });
  // sincronizações da casca recriam as abas: o player e a foto voltam a refletir o estado real
  const depois0 = A.depois;
  // alertas zerados não alarmam: ícone de ok e tom neutro; os demais mostram que abrem a lista
  const zeraAlertas = (L, s) => s.querySelectorAll('.am-al button[data-tipo=alerta]').forEach((b) => { const n = Number((b.querySelector('b') || {}).textContent || 0); if (n) { if (!b.querySelector('.am-alv')) b.insertAdjacentHTML('beforeend', `<span class="am-alv" aria-hidden="true">${L.ic('seta')}</span>`); b.removeAttribute('data-zero'); } else { b.dataset.zero = '1'; const i = b.querySelector('i'); if (i) i.innerHTML = L.ic('okc'); } });
  A.depois = (L, t, s) => { depois0(L, t, s); if (t === 'home') zeraAlertas(L, s); player(); };
  if (window.LAB && window.LAB.L) { window.LAB.L.F.repertorio = (id) => repertorio(window.LAB.L, id); window.LAB.L.F.traje = (id) => traje(window.LAB.L, id); }
})();
