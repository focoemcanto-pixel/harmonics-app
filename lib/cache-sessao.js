// Caches das telas do painel: só em memória (nunca localStorage/IndexedDB), presos à identidade da sessão.
// Quando a identidade muda (saída, sessão expirada, outra conta na mesma aba) todos são esvaziados.
const limpadores = new Set();
let donoAtual;

export function registrarCache(limpar) {
  limpadores.add(limpar);
  return () => limpadores.delete(limpar);
}

export function limparCachesDaSessao() {
  for (const limpar of limpadores) {
    try { limpar(); } catch { /* um cache com defeito não impede a limpeza dos outros */ }
  }
}

// Chamado pelo AuthContext a cada sessão aplicada. undefined = ainda não conhecido.
export function definirDonoDaSessao(userId) {
  const id = userId || null;
  if (donoAtual !== undefined && donoAtual !== id) limparCachesDaSessao();
  donoAtual = id;
}

// Troca, criação ou exclusão de workspace (useCurrentWorkspace dispara este evento): dados de outro workspace saem.
if (typeof window !== 'undefined') {
  window.addEventListener('harmonics:current-workspace-invalidated', () => limparCachesDaSessao());
}

// Chave das telas: só existe com a identidade confirmada (antes disso, nada é lido do cache).
export function chaveDaSessao(...partes) {
  return donoAtual ? [donoAtual, ...partes].join('|') : null;
}

export function donoDaSessao() {
  return donoAtual ?? null;
}

// Cache de uma tela: uma leitura por chave (usuário + workspace + filtros), com idade e busca deduplicada.
export function criarCacheDeTela({ validadeMs = 60_000 } = {}) {
  let entrada = null;
  let emVoo = null;
  registrarCache(() => { entrada = null; emVoo = null; });
  return {
    ler(chave) {
      return chave && entrada && entrada.chave === chave ? entrada.dados : null;
    },
    fresco(chave) {
      return Boolean(chave && entrada && entrada.chave === chave && Date.now() - entrada.em < validadeMs);
    },
    gravar(chave, dados) {
      if (!chave) return;
      entrada = { chave, dados, em: Date.now() };
    },
    // Uma só busca em voo por chave: montagens repetidas reaproveitam a mesma promessa.
    buscar(chave, carregar) {
      if (emVoo && emVoo.chave === chave) return emVoo.promessa;
      const promessa = Promise.resolve().then(carregar);
      const registro = { chave, promessa };
      emVoo = registro;
      promessa.finally(() => { if (emVoo === registro) emVoo = null; }).catch(() => {});
      return promessa;
    },
    limpar() { entrada = null; emVoo = null; },
  };
}
