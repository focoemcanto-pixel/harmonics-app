// Copia o artefato aprovado "Portal do Membro 2.0 · Cortejo Amethyst" (versão 1798248271-da0b) para public/membro/cortejo/,
// aplicando SÓ a lista fechada de ajustes abaixo (caminhos, memória, ligação às ações reais). Tudo o mais é byte a byte.
// Uso: node scripts/amethyst-sync.mjs <pasta-do-artefato>   (fonte: dos/propostas/2026-12-25-hx-membro2/cortejo, commit 2dade0e)
// Gera public/membro/cortejo/amethyst-manifest.json com o sha256 original (conferível com list_files do artefato) e o final.
import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto';
const SRC = path.resolve(process.argv[2] || ''); const OUT = path.resolve('public/membro/cortejo');
if (!fs.existsSync(path.join(SRC, 'amethyst.js'))) { console.error('pasta do artefato inválida:', SRC); process.exit(1); }
const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');
const R = '/membro/cortejo/';

// [arquivo de origem, arquivo final, ajustes: [motivo, procurar, trocar, ocorrências esperadas]]
const PLANO = [
  ['base7.css', 'base7.css', []],
  ['amethyst.css', 'amethyst.css', []],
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
  ]],
  ['amethyst-abas.js', 'amethyst-abas.js', [
    ['caminho: violino e arco', '"obj/', '"' + R + 'obj/', 2],
    ['ação real: Montar/Editar abre a gestão real da escala', 'data-a="simula" data-t="Montar escala"', 'data-a="gerir-escala" data-id="${o.id}"', 1],
    ['ação real: WhatsApp com o telefone real do músico', 'href="#" data-a="wa" aria-label', 'href="#" data-a="wa" data-tel="${esc(x.tel)}" aria-label', 1],
    ['texto: a referência toca de verdade (não é simulada)', 'Referência simulada · ', 'Referência · ', 1],
    ['sem painel de demonstração no app real', '<div class="am-sec">${L.demo()}</div>', '', 1],
  ]],
  ['lab7.js', 'casca.js', [
    ['caminho: fotos', "'fotos/'", "'" + R + "fotos/'", 1],
    ['eventos presos ao app (não ao documento inteiro)', "document.addEventListener('submit'", "app.addEventListener('submit'", 1],
    ['eventos presos ao app', "document.addEventListener('change'", "app.addEventListener('change'", 1],
    ['eventos presos ao app', "document.addEventListener('click'", "app.addEventListener('click'", 1],
    ['teclado só com o app na tela', "document.addEventListener('keydown', (e) => { if (e.key", "document.addEventListener('keydown', (e) => { if (!app.isConnected) return; if (e.key", 1],
    ['ações reais (rota, Live, WhatsApp, escala, PDF/player, notificações, sair, disponibilidade) passam por __AM_ACOES antes da simulação', "    if (D && D.acao && D.acao(k, a, L)) return;", "    if (D && D.acao && D.acao(k, a, L)) return;\n    if (window.__AM_ACOES && window.__AM_ACOES.trata(k, a, L)) return;", 1],
    ['convite: o aviso de sucesso vem do servidor (não antes da resposta)', "atualiza(); aviso(k === 'aceitar' ? 'Convite aceito com sucesso.' : 'Convite recusado com sucesso.');", 'atualiza();', 1],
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
fs.writeFileSync(path.join(OUT, 'amethyst-manifest.json'), JSON.stringify(manifest, null, 1) + '\n');
console.log(`ok: ${manifest.arquivos.length} arquivos; ajustes: ${manifest.arquivos.reduce((a, x) => a + x.ajustes.length, 0)}`);
