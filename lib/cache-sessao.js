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

// Geração dos dados: sobe a cada gravação (POST/PUT/PATCH/DELETE de qualquer tela, inclusive o Supabase).
// Uma leitura só é fresca se nenhuma gravação aconteceu desde que ela começou; senão a tela mostra a última
// leitura e revalida em silêncio. Assim, criar um pré-contrato na Hoje nunca deixa a Agenda velha.
let geracao = 0;
export function geracaoDosDados() { return geracao; }
export function marcarDadosAlterados() { geracao += 1; }

const METODOS_DE_LEITURA = new Set(['GET', 'HEAD', 'OPTIONS']);
export function envolverFetch(original) {
  return function fetchComMarca(entrada, init) {
    const metodo = String(init?.method || (typeof Request !== 'undefined' && entrada instanceof Request ? entrada.method : 'GET')).toUpperCase();
    if (METODOS_DE_LEITURA.has(metodo)) return original(entrada, init);
    marcarDadosAlterados();
    const pedido = original(entrada, init);
    // Marca de novo ao terminar: uma leitura que começou durante a gravação também fica velha.
    Promise.resolve(pedido).then(marcarDadosAlterados, marcarDadosAlterados);
    return pedido;
  };
}
// Instalado antes de o cliente Supabase ser criado (ele é carregado sob demanda e captura o fetch global).
if (typeof window !== 'undefined' && typeof window.fetch === 'function' && !window.fetch.__hxMarca) {
  const envolvido = envolverFetch(window.fetch.bind(window));
  envolvido.__hxMarca = true;
  window.fetch = envolvido;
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
      return Boolean(chave && entrada && entrada.chave === chave && Date.now() - entrada.em < validadeMs
        && entrada.geracao === geracao);
    },
    // geracaoInicio: geracaoDosDados() de quando a leitura começou (padrão: agora).
    gravar(chave, dados, geracaoInicio = geracao) {
      if (!chave) return;
      entrada = { chave, dados, em: Date.now(), geracao: geracaoInicio };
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
