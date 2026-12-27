// Copia o artefato aprovado "Portal do Membro 2.0 · Cortejo Amethyst" (versão 1798248271-da0b) para public/membro/cortejo/,
// aplicando SÓ a lista fechada de ajustes abaixo (caminhos, memória, ligação às ações reais). Tudo o mais é byte a byte.
// Uso: node scripts/amethyst-sync.mjs <pasta-do-artefato>   (fonte: dos/propostas/2026-12-25-hx-membro2/cortejo, commit 2dade0e)
// Gera public/membro/cortejo/amethyst-manifest.json com o sha256 original (conferível com list_files do artefato) e o final.
import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto';
const SRC = path.resolve(process.argv[2] || ''); const OUT = path.resolve(process.argv[3] || 'public/membro/cortejo'); // 3º argumento: pasta de ensaio
if (!fs.existsSync(path.join(SRC, 'amethyst.js'))) { console.error('pasta do artefato inválida:', SRC); process.exit(1); }
const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');
const R = '/membro/cortejo/';

const MANTEM = "  // (porte) sincronização de dados com a Home aberta: a cena continua montada (mesmo canvas, mesmos quadros, sem fade e sem\n  // remontar o arraste). Compara o HTML novo com o da última renderização e troca só os blocos que mudaram.\n  mantem(L, t, s, ant, html) {\n    if (t !== 'home' || !ant) return false; const sec = L.$('.am-cortejo', s); const c = this.cena; if (!sec || !c.cv || !sec.contains(c.cv)) return false;\n    const A = document.createElement('template'), B = document.createElement('template'); A.innerHTML = ant; B.innerHTML = html;\n    const a = [...A.content.children], b = [...B.content.children], v = [...s.children]; const iS = v.indexOf(sec);\n    if (a.length !== b.length || v.length !== b.length || !a[iS].matches('.am-cortejo') || !b[iS].matches('.am-cortejo')) return false;\n    const foco = document.activeElement; const tr = [];\n    const troca = (vv, aa, bb) => { if (!vv || !aa || !bb || aa.outerHTML === bb.outerHTML) return; let cam = null;\n      if (foco && vv.contains(foco)) { cam = []; for (let n = foco; n !== vv; n = n.parentElement) cam.unshift([...n.parentElement.children].indexOf(n)); }\n      vv.replaceWith(bb); tr.push(bb); if (cam) { let n = bb; for (const i of cam) n = n && n.children[i]; if (n && n.focus) n.focus({ preventScroll: true }); } };\n    v.forEach((vv, i) => { const aa = a[i], bb = b[i];\n      if (i === iS) { ['.am-quando', '.am-sem'].forEach((q) => troca(vv.querySelector(q), aa.querySelector(q), bb.querySelector(q))); vv.dataset.k = bb.dataset.k; vv.dataset.cena = bb.dataset.cena; vv.style.setProperty('--k', bb.dataset.k); return; }\n      if (aa.outerHTML === bb.outerHTML) return; const fv = [...vv.children], fa = [...aa.children], fb = [...bb.children];\n      if (fb.length && fv.length === fb.length && fa.length === fb.length && aa.cloneNode(false).outerHTML === bb.cloneNode(false).outerHTML) fv.forEach((f, j) => troca(f, fa[j], fb[j])); else troca(vv, aa, bb); });\n    tr.forEach((n) => { L.conta(n); const di = n.matches('[data-a-in=data]') ? n : n.querySelector('[data-a-in=data]'); if (di) di.addEventListener('change', (e) => { if (e.target.value) { e.stopPropagation(); this.escolhe(L, e.target.value); } }, true); });\n    const al = this.alvoDe(+sec.dataset.k); if (!c.arrasto && al !== c.alvo) { c.alvo = al; if (L.reduz()) c.pos = al; this.carregar(L); this.pede(); }\n    return true;\n  },\n";

// [arquivo de origem, arquivo final, ajustes: [motivo, procurar, trocar, ocorrências esperadas]]
const PLANO = [
  ['base7.css', 'base7.css', []],
  ['amethyst.css', 'amethyst.css', [
    ['caminho: pôster desfocado do fundo (o caminho relativo do artefato dava 404 a cada abertura)', 'url(quadros/poster-mini.jpg)', 'url(poster-mini.jpg)', 1],
  ]],
  ['comum3.js', 'comum3.js', []],
  ['amethyst.js', 'amethyst.js', [
    // os 97 quadros, o pôster e a cena neutra já estão em /membro/cortejo/ (idênticos byte a byte aos de quadros/ do artefato)
    ['caminho: quadros servidos em /membro/cortejo/', '`quadros/q${', '`' + R + 'q${', 1],
    ['caminho: pôster e cena neutra', 'src="quadros/', 'src="' + R, 2],
    ['memória (teto 48 MB): janela de 6 quadros em vez de 7', 'const JAN = 7;', 'const JAN = 6;', 1],
    ['memória (teto 48 MB): decodifica a 616×924', 'resizeWidth: 630, resizeHeight: 945', 'resizeWidth: 616, resizeHeight: 924', 1],
    ['memória: guarda o conjunto desejado atual', 'c.img.forEach((im, i) => { if (im && !quer.has(i))', 'this.quer = quer; c.img.forEach((im, i) => { if (im && !quer.has(i))', 1],
    ['memória: quadro que chega fora do conjunto é liberado na hora', '.then((im) => { c.img[i] = im;', '.then((im) => { if (!this.quer || !this.quer.has(i) || c.img[i]) { im.close && im.close(); return; } c.img[i] = im;', 1],
    ['ação real: sino abre as notificações reais', 'data-a="simula" data-t="Notificações"', 'data-a="notificacoes"', 1],
    ['cena: mede o corredor quando ele aparece ou muda de tamanho (Home desenhada escondida nascia com 0 px e a cena não aparecia)', "const dpr = Math.min(2, devicePixelRatio || 1); const r = sec.getBoundingClientRect(); cv.width = Math.round(r.width * dpr); cv.height = Math.round(r.height * dpr);", "let pxPorDia = 130; const mede = () => { const r = sec.getBoundingClientRect(); const dpr = Math.min(2, devicePixelRatio || 1); const w = Math.round(r.width * dpr), h = Math.round(r.height * dpr); if (!w || !h) return; pxPorDia = r.width * .34; if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; this.desenha(); } };\n    cv.width = cv.height = 0; mede(); if (c.ro) c.ro.disconnect(); c.ro = new ResizeObserver(mede); c.ro.observe(sec);", 1],
    ['cena: largura do arraste acompanha a medida', 'let x0 = 0, p0 = 0, mov = false, id = null; const pxPorDia = r.width * .34;', 'let x0 = 0, p0 = 0, mov = false, id = null;', 1],
    ['cena: sem área visível não desenha', 'const W = cv.width, H = cv.height; const f =', 'const W = cv.width, H = cv.height; if (!W || !H) return; const f =', 1],
    ['fluidez: na sincronização de dados a cena fica montada; só os blocos que mudaram são trocados', "  depois(L, t, s) { if (t === 'home') {", MANTEM + "  depois(L, t, s) { if (t === 'home') {", 1],
  ]],
  ['amethyst-abas.js', 'amethyst-abas.js', [
    ['caminho: violino e arco', '"obj/', '"' + R + 'obj/', 2],
    ['ação real: Montar/Editar abre a gestão real da escala', 'data-a="simula" data-t="Montar escala"', 'data-a="gerir-escala" data-id="${o.id}"', 1],
    ['ação real: WhatsApp com o telefone real do músico', 'href="#" data-a="wa" aria-label', 'href="#" data-a="wa" data-tel="${esc(x.tel)}" aria-label', 1],
    ['escala: a janela busca a equipe real ao abrir e não afirma "sem escala" antes da resposta', "function escala(L, id) {\n    const o = L.op(L.C.ev(id)); const eq = o.eq; const n = eq.length;\n    L.folha('Escala', `", "function escala(L, id, cg) {\n    const o = L.op(L.C.ev(id)); const eq = o.eq; const n = eq.length; const busca = !cg && window.__AM_ACOES && window.__AM_ACOES.equipe; const E = cg || (busca ? { lendo: 1 } : {}); const antes = JSON.stringify(eq);\n    const html = `", 1],
    ['escala: posição de cada pessoa na lista (mensagem pronta do WhatsApp)', 'eq.map((x) => `<li>${L.ic(L.instr(x.funcao))}', 'eq.map((x, i) => `<li>${L.ic(L.instr(x.funcao))}', 1],
    ['escala: WhatsApp sabe o evento e a pessoa', 'data-tel="${esc(x.tel)}" aria-label', 'data-tel="${esc(x.tel)}" data-id="${o.id}" data-i="${i}" aria-label', 1],
    ['escala: telefone vazio não deixa separador solto', '${esc(x.funcao)} · ${esc(x.tel)}', "${esc([x.funcao, x.tel].filter(Boolean).join(' · '))}", 1],
    ['escala: recusado e reserva com o nome certo', "${x.st === 'confirmado' ? 'Confirmado' : 'Pendente'}", "${{ confirmado: 'Confirmado', recusado: 'Recusado', reserva: 'Reserva' }[x.st] || 'Pendente'}", 1],
    ['escala: carregando e erro', ": '<p><b>Sem escala montada até o momento.</b>", ": E.lendo ? '<p role=\"status\">Buscando a equipe…</p>' : E.erro ? `<p role=\"alert\"><b>${esc(E.erro)}</b></p><button type=\"button\" class=\"bt-l f-w\" data-a=\"escala\" data-id=\"${o.id}\">Tentar de novo</button>` : '<p><b>Sem escala montada até o momento.</b>", 1],
    ['escala: Editar/Montar segue a permissão real de montar escala (como no portal atual), não a de ver alertas', "${L.C.gestor() ? `<button type=\"button\" class=\"bt-l f-w\" data-a=\"gerir-escala\"", "${L.C.montaEscala() && !(!n && (E.lendo || E.erro)) ? `<button type=\"button\" class=\"bt-l f-w\" data-a=\"gerir-escala\"", 1],
    ['escala: atualiza a janela aberta sem reabrir', "${n ? 'Editar' : 'Montar'}</button>` : ''}`, 'am-folha');", "${n ? 'Editar' : 'Montar'}</button>` : ''}`; const F = L.$('.folha.am-folha');\n    if (cg && F) { [...F.children].slice(1).forEach((x) => x.remove()); F.insertAdjacentHTML('beforeend', html); } else { L.folha('Escala', html, 'am-folha'); L.$('.folha.am-folha').dataset.ev = id; }\n    if (busca) window.__AM_ACOES.equipe(id).then((r) => { const f = L.$('.folha.am-folha'); if (f && f.dataset.ev === id && (!n || r.erro || JSON.stringify(L.op(L.C.ev(id)).eq) !== antes)) { if (!r.erro || !L.op(L.C.ev(id)).eq.length) escala(L, id, r); else L.aviso(r.erro); } });", 1],
    ['texto: a referência toca de verdade (não é simulada)', 'Referência simulada · ', 'Referência · ', 1],
    ['sem painel de demonstração no app real', '<div class="am-sec">${L.demo()}</div>', '', 1],
  ]],
  ['lab7.js', 'casca.js', [
    ['caminho: fotos', "'fotos/'", "'" + R + "fotos/'", 1],
    ['dado real: funções do cadastro (Vocal Masculino, Tecladista, Percussão…) ganham o ícone certo; função desconhecida ou vazia usa a nota, não a bateria', "/voz|coro/.test(n) ? 'voz' : /violao|guitarra|baixo|viol|cello/.test(n) ? 'cordas' : /piano|teclado/.test(n) ? 'piano' : /flauta|sax/.test(n) ? 'sopro' : 'bateria'", "/flauta|sax|trompete|trombone|clarinet|trompa|oboe/.test(n) ? 'sopro' : /voz|coro|vocal|cant|sopran|tenor|bariton|contralto/.test(n) ? 'voz' : /violao|guitarra|baixo|viol|cello|harpa|cavaqu|bandolim|ukulele/.test(n) ? 'cordas' : /piano|teclad|orgao/.test(n) ? 'piano' : /bateri|percuss|cajon|pandeiro|tambor/.test(n) ? 'bateria' : 'nota'", 1],
    ['fluidez: guarda o HTML da última renderização de cada aba', 'const sujo = new Set(); let primeira = true;', 'const sujo = new Set(); let primeira = true; const fonte = {}; const sinc = new Set();', 1],
    ['fluidez: sincronização não redesenha aba igual nem remonta a cena', "function render(t) { const s = $(`.aba[data-aba=\"${t}\"]`, app); if (!s) return; const top = s.scrollTop; s.innerHTML = D0()[t](L, M[t === 'escalas' ? 'agenda' : t]()); s.dataset.on = '1';", "function render(t) { const s = $(`.aba[data-aba=\"${t}\"]`, app); if (!s) return; const html = D0()[t](L, M[t === 'escalas' ? 'agenda' : t]());\n    // (porte) sincronização de dados: aba com o mesmo HTML não é tocada; na Home a cena fica montada (DIR.mantem)\n    if (sinc.delete(t) && s.dataset.on && (fonte[t] === html || (D0().mantem && D0().mantem(L, t, s, fonte[t], html)))) { fonte[t] = html; sujo.delete(t); return; }\n    const top = s.scrollTop; s.innerHTML = html; fonte[t] = html; s.dataset.on = '1';", 1],
    ['fluidez: entrada própria para dados novos do servidor (sincroniza)', "function atualiza() { sujo.clear(); ABAS.forEach(([k]) => sujo.add(k)); render(aba()); contaConv(); }", "function atualiza() { sinc.clear(); sujo.clear(); ABAS.forEach(([k]) => sujo.add(k)); render(aba()); contaConv(); }\n  // (porte) dados novos do servidor: marca as abas para conferir; só redesenha o que mudou de fato\n  function sincroniza() { ABAS.forEach(([k]) => { sujo.add(k); sinc.add(k); }); render(aba()); contaConv(); }", 1],
    ['fluidez: sincroniza exposto ao portal', 'const L = { render, atualiza, ', 'const L = { render, atualiza, sincroniza, ', 1],
    ['eventos presos ao app (não ao documento inteiro)', "document.addEventListener('submit'", "app.addEventListener('submit'", 1],
    ['eventos presos ao app', "document.addEventListener('change'", "app.addEventListener('change'", 1],
    ['eventos presos ao app', "document.addEventListener('click'", "app.addEventListener('click'", 1],
    ['teclado só com o app na tela', "document.addEventListener('keydown', (e) => { if (e.key", "document.addEventListener('keydown', (e) => { if (!app.isConnected) return; if (e.key", 1],
    ['ações reais (rota, Live, WhatsApp, escala, PDF/player, notificações, sair, disponibilidade) passam por __AM_ACOES antes da simulação', "    if (D && D.acao && D.acao(k, a, L)) return;", "    if (D && D.acao && D.acao(k, a, L)) return;\n    if (window.__AM_ACOES && window.__AM_ACOES.trata(k, a, L)) return;", 1],
    ['convite: o aviso de sucesso vem do servidor (não antes da resposta)', "atualiza(); aviso(k === 'aceitar' ? 'Convite aceito com sucesso.' : 'Convite recusado com sucesso.');", 'atualiza();', 1],
    ['traje: foto de referência aprovada no Admin (event_outfits); sem foto, a folha fica como no artefato', `.join('')}</div><h3>\${esc(t.p.nome)}</h3><p><b>\${t.tipo ===`, `.join('')}</div>\${['masculino', 'feminino'].filter((k) => (t.imagens || {})[k]).length ? \`<div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;margin-top:12px">\${['masculino', 'feminino'].filter((k) => t.imagens[k]).map((k) => \`<img src="\${esc(t.imagens[k])}" alt="Referência de traje \${k}: \${esc(t.p.nome)}" loading="lazy" decoding="async" style="display:block;width:100%;aspect-ratio:3/4;object-fit:cover;object-position:50% 30%;border-radius:12px">\`).join('')}</div>\` : ''}<h3>\${esc(t.p.nome)}</h3><p><b>\${t.tipo ===`, 1],
    ['traje: orientação feminina vem do cadastro', '<dd>Vestido, macacão, saia ou conjunto dentro da paleta</dd>', "<dd>${esc(t.p.nota || 'Vestido, macacão, saia ou conjunto dentro da paleta')}</dd>", 1],
    ['sem painel de demonstração', "const demo = () => `", "const demo = () => ''; const demo0 = () => `", 1],
    ['texto real: autor e data da nota da banda (o protótipo tinha um texto fictício fixo)', '<p class="f-peq">Atualizada em 22/12 por Marques (fictício).</p>', '${o.e.notaEm ? `<p class="f-peq">Atualizada em ${esc(String(o.e.notaEm).slice(8, 10) + "/" + String(o.e.notaEm).slice(5, 7))}${o.e.notaPor ? " por " + esc(o.e.notaPor) : ""}</p>` : ""}', 1],
    ['ação real: player e PDF sabem de qual evento são', 'data-a="simula" data-t="Abrir player"', 'data-a="simula" data-t="Abrir player" data-id="${id}"', 1],
    ['ação real: player e PDF sabem de qual evento são', 'data-a="simula" data-t="Visualizar PDF"', 'data-a="simula" data-t="Visualizar PDF" data-id="${id}"', 1],
    ['âncora (#) de outra parte do app não desliga a direção única', "if ((DIR[n] ? n : null) !== S().d7) { C.set({ d7: DIR[n] ? n : null }); casca(); }", "if ((DIR[n] ? n : um) !== S().d7) { C.set({ d7: DIR[n] ? n : um }); casca(); }", 1],
  ]],
];
// a resposta animada do convite (amethyst-abas) também avisava antes do servidor
PLANO[4][2].push(['convite: o aviso de sucesso vem do servidor', "L.atualiza(); L.aviso(ok ? 'Convite aceito com sucesso.' : 'Convite recusado com sucesso.');", 'L.atualiza();', 1]);

const manifest = { artefato: 'Portal do Membro 2.0 · Cortejo Amethyst', versao: '1798248271-da0b', fonte: 'dos 2dade0e propostas/2026-12-25-hx-membro2/cortejo', arquivos: [] };
for (const [de, para, ajustes] of PLANO) {
  const orig = fs.readFileSync(path.join(SRC, de)); let txt = orig.toString('utf8'); const feitos = [];
  for (const [motivo, a, b, n] of ajustes) {
    const c = txt.split(a).length - 1; if (c !== n) { console.error(`${de}: "${motivo}" esperava ${n} ocorrência(s), achou ${c}`); process.exit(1); }
    txt = txt.split(a).join(b); feitos.push({ motivo, procurar: a, trocar: b, ocorrencias: n });
  }
  fs.writeFileSync(path.join(OUT, para), txt);
  manifest.arquivos.push({ de, para, sha256_original: sha(orig), sha256_final: sha(Buffer.from(txt)), ajustes: feitos });
}
// fotos de domínio público do artefato (com créditos), byte a byte
fs.mkdirSync(path.join(OUT, 'fotos'), { recursive: true });
for (const f of fs.readdirSync(path.join(SRC, 'fotos'))) { const b = fs.readFileSync(path.join(SRC, 'fotos', f)); fs.writeFileSync(path.join(OUT, 'fotos', f), b); manifest.arquivos.push({ de: 'fotos/' + f, para: 'fotos/' + f, sha256_original: sha(b), sha256_final: sha(b), ajustes: [] }); }
// telas da reforma de 27/12 (código próprio do app, não do artefato): entram na versão para o cache do aparelho trocar junto
for (const f of ['amethyst-reforma.js', 'amethyst-reforma.css']) { const b = fs.readFileSync(path.join('public/membro/cortejo', f)); if (path.resolve(OUT) !== path.resolve('public/membro/cortejo')) fs.writeFileSync(path.join(OUT, f), b); manifest.arquivos.push({ de: null, para: f, proprio: true, sha256_original: sha(b), sha256_final: sha(b), ajustes: [] }); }
// Versão pelo conteúdo: os arquivos ficam 7 dias em cache no aparelho, então todo ajuste precisa mudar o endereço (?v=).
if (!process.argv[3]) fs.writeFileSync('lib/membro/amethyst-versao.mjs', `// Gerado por scripts/amethyst-sync.mjs a partir do conteúdo de public/membro/cortejo. Não editar.\nexport const AMETHYST_VERSAO = '${sha(Buffer.from(manifest.arquivos.map((a) => a.sha256_final).join(''))).slice(0, 12)}';\n`);
fs.writeFileSync(path.join(OUT, 'amethyst-manifest.json'), JSON.stringify(manifest, null, 1) + '\n');
console.log(`ok: ${manifest.arquivos.length} arquivos; ajustes: ${manifest.arquivos.reduce((a, x) => a + x.ajustes.length, 0)}`);
