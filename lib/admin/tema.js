// Tema do painel: 'auto' segue o aparelho; 'dia' e 'noite' são escolhas da pessoa, só neste aparelho.
export const TEMA_CHAVE = 'harmonics:admin-tema';
export const TEMAS = ['auto', 'dia', 'noite'];

export function normalizarTema(valor) {
  return TEMAS.includes(valor) ? valor : 'auto';
}

export function lerTema() {
  try {
    return normalizarTema(window.localStorage.getItem(TEMA_CHAVE));
  } catch {
    return 'auto';
  }
}

export function aplicarTema(tema) {
  const raiz = document.documentElement;
  if (normalizarTema(tema) === 'auto') raiz.removeAttribute('data-hx-tema');
  else raiz.setAttribute('data-hx-tema', tema);
}

const EVENTO = 'harmonics:admin-tema';

export function gravarTema(tema) {
  const valor = normalizarTema(tema);
  try {
    window.localStorage.setItem(TEMA_CHAVE, valor);
  } catch {
    // sem armazenamento: vale só até recarregar.
  }
  aplicarTema(valor);
  window.dispatchEvent(new Event(EVENTO));
}

export function assinarTema(aviso) {
  window.addEventListener(EVENTO, aviso);
  window.addEventListener('storage', aviso);
  return () => {
    window.removeEventListener(EVENTO, aviso);
    window.removeEventListener('storage', aviso);
  };
}

// Roda antes da primeira pintura para não piscar o tema errado.
export const TEMA_BOOT_SCRIPT = `try{var t=localStorage.getItem('${TEMA_CHAVE}');if(t==='dia'||t==='noite')document.documentElement.setAttribute('data-hx-tema',t)}catch(e){}`;
