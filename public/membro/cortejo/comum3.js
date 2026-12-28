// Utilitários da rodada v3 (sem telas): listas por eixo, programa do dia, anel de preparo.
// Cada direção monta as próprias telas com isto; nenhuma composição de tela é compartilhada.
window.HX3 = function (api) {
  const { C, S, esc, ic } = api;
  const dataDe = (e) => new Date(e.data + 'T' + e.hora);
  const ordena = (l) => l.slice().sort((a, b) => dataDe(a) - dataDe(b));
  // base da agenda: regra atual (músico vê só a própria escala; gestão vê a geral) + convites pendentes (N-08, proposta)
  function base() {
    const ids = new Set(); const l = [];
    C.agenda().concat(C.convitesPendentes()).forEach((e) => { if (!ids.has(e.id)) { ids.add(e.id); l.push(e); } });
    return ordena(l);
  }
  function filtrar(l, f) {
    if (f === 'minha') return l.filter((e) => C.part(e) === 'minha' && !C.feito(e));
    if (f === 'convite') return l.filter((e) => C.part(e) === 'convite');
    if (f === 'geral') return l.filter((e) => C.part(e) === 'geral' && !C.feito(e));
    if (f === 'concluidos') return l.filter((e) => C.feito(e));
    return l;
  }
  function filtros(f) {
    const ops = [['tudo', 'cal', 'Tudo'], ['minha', 'okc', 'Minha escala'], ['convite', 'sino', 'Convites'], ...(C.gestor() ? [['geral', 'globo', 'Geral']] : []), ['concluidos', 'ok', 'Concluídos']];
    return `<div class="hx-filtros" role="group" aria-label="Filtrar agenda">${ops.map(([k, i, r]) => `<button type="button" data-acao="filtro" data-f="${k}" aria-pressed="${f === k}">${ic(i)}${r}</button>`).join('')}<button type="button" data-acao="legenda" aria-label="Como ler as cores">${ic('alerta')}Legenda</button></div>`;
  }
  const desloca = (hm, d) => { const [a, b] = hm.split(':').map(Number); const t = (a * 60 + b + d + 1440) % 1440; return String(Math.floor(t / 60)).padStart(2, '0') + ':' + String(t % 60).padStart(2, '0'); };
  const h = (hm) => hm.replace(':', 'h').replace(/h00$/, 'h');
  // programa do dia: só com dados existentes (chegada = regra atual; antessala/receptivo se contratados; fim pela duração dos serviços)
  function programa(e) {
    const p = [[C.chegada(e), 'Chegada', 'mapa']];
    if (e.antessala) p.push([desloca(e.hora, -30), 'Antessala', 'nota']);
    p.push([e.hora, (e.servicos && e.servicos[0] && e.servicos[0].nome) || 'Início', 'live']);
    const dur = (e.servicos || []).reduce((a, x) => a + C.minutos(x.duracao), 0);
    if (e.receptivo) p.push([desloca(e.hora, 60), 'Receptivo', 'som']);
    if (dur) p.push([desloca(e.inicioReal || e.hora, dur), 'Fim previsto', 'relogio']);
    return p.map(([t, r, i]) => ({ t, h: h(t), r, i }));
  }
  function anel(e, tam) {
    const p = C.progresso(e); const r = (tam || 34) / 2 - 3; const c = 2 * Math.PI * r; const f = p.total ? p.feitas / p.total : 0;
    return `<svg class="hx-anel3" width="${tam || 34}" height="${tam || 34}" viewBox="0 0 ${tam || 34} ${tam || 34}" role="img" aria-label="${p.feitas} de ${p.total} músicas estudadas"><circle cx="50%" cy="50%" r="${r}" fill="none" stroke="#ffffff1f" stroke-width="3"/><circle cx="50%" cy="50%" r="${r}" fill="none" stroke="var(--p-minha)" stroke-width="3" stroke-linecap="round" stroke-dasharray="${c * f} ${c}" transform="rotate(-90 ${(tam || 34) / 2} ${(tam || 34) / 2})"/></svg>`;
  }
  const ativoOuProximo = () => { const l = base().filter((e) => C.part(e) !== 'convite'); return l.find((e) => C.ativo(e)) || l.find((e) => !C.feito(e)); };
  const pilhaEquipe = (e, n) => { const l = e.escala.slice(0, n || 4); return l.length ? `<span class="hx-pilha" role="img" aria-label="Equipe: ${l.map((x) => esc(x.nome)).join(', ')}">${l.map((x) => api.avatar(x.nome, { eu: x.nome === C.D.membro.nome, st: x.st, tam: 28 })).join('')}${e.escala.length > l.length ? `<em>+${e.escala.length - l.length}</em>` : ''}</span>` : ''; };
  const dataCurtaTxt = (e) => { const d = new Date(e.data + 'T00:00'); return C.DIAS[d.getDay()].slice(0, 3) + ' ' + d.getDate() + ' ' + C.MESES[d.getMonth()].slice(0, 3); };
  return { base, filtrar, filtros, programa, anel, ativoOuProximo, pilhaEquipe, dataCurtaTxt, ordena, dataDe, h, desloca };
};
