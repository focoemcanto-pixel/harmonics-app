import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const ler = (p) => fs.readFileSync(new URL('../' + p, import.meta.url), 'utf8');

test('montagem: quadro de vagas pela regra canônica de cobertura (não por comparação literal de nomes)', () => {
  const m = ler('components/escalas/MontagemEquipe.jsx');
  assert.ok(m.includes('vagasDaEscala({ servicos: serviceSpecs, evento, equipe })'));
  assert.ok(!/lerVagas\(/.test(m));
});

test('montagem: reabrir mostra o que já foi lido e confere em silêncio; serviços chegam com a escala e não piscam', () => {
  const t = ler('components/eventos/EventoEscalaTab.js');
  assert.ok(/if \(cached\) \{\s*applyScaleSnapshot\(cached\);\s*setCarregando\(false\);/.test(t), 'cache aplicado antes de buscar');
  assert.ok(t.includes('if (!silencioso) setCarregando(true);'), 'sem esqueleto na conferência');
  assert.ok(t.includes("if (silencioso) return; // sem rede"), 'erro de rede na conferência não apaga a tela');
  assert.ok(t.includes('/services`') && t.includes('servicos: servicosLidos'), 'serviços lidos junto e guardados no cache');
  assert.ok(/setServiceSpecs = useCallback\(\(valor\) => \{ if \(Array\.isArray\(valor\)\)/.test(t), 'limpar (null) ao remontar é ignorado');
  assert.ok(t.includes('editandoRef.current') && t.includes('escalaLocal: escalaLocalRef.current'), 'conferência não apaga edição em curso');
});

test('montagem no portal: botões claros com texto legível e estados explícitos', () => {
  const c = ler('components/membro/amethyst/montagem-membro.css');
  assert.ok(c.includes('.hx-admin.am-montagem .hx-tecla{color:var(--tec-t,#171019)}'));
  assert.ok(/:disabled\{/.test(c) && /\[aria-busy=true\]/.test(c) && /:focus-visible/.test(c));
  assert.ok(ler('components/membro/amethyst/MontagemEscalaMembro.jsx').includes("import './montagem-membro.css';"));
});

test('reabrir a montagem nasce com a cópia já lida, sem esqueleto no primeiro quadro', () => {
  const src = fs.readFileSync(new URL('../components/eventos/EventoEscalaTab.js', import.meta.url), 'utf8');
  assert.match(src, /const \[inicial\] = useState\(\(\) => getCachedScale\(eventId\)\)/);
  assert.match(src, /useState\(\(\) => !inicial\)/);
});
