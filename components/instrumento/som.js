'use client';

// Som do instrumento (artefato Instrumento): desligado por padrão, liga só por gesto do usuário.
// Tons curtos gerados no próprio navegador; nenhum arquivo nem rede.
const CHAVE = 'hx-som';
let contexto = null;
let ligado = false;
const ouvintes = new Set();

export function somLigado() {
  return ligado;
}

export function ouvirSom(fn) {
  ouvintes.add(fn);
  return () => ouvintes.delete(fn);
}

export function alternarSom() {
  ligado = !ligado;
  try { localStorage.setItem(CHAVE, ligado ? '1' : '0'); } catch {}
  if (ligado) {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (Ctx) { contexto ||= new Ctx(); contexto.resume?.(); }
    toca(330);
  }
  ouvintes.forEach((fn) => fn(ligado));
  return ligado;
}

// Só restaura a preferência; o áudio em si só é criado no próximo toque (regra dos navegadores).
export function restaurarSom() {
  try { ligado = localStorage.getItem(CHAVE) === '1'; } catch { ligado = false; }
  ouvintes.forEach((fn) => fn(ligado));
  return ligado;
}

export function toca(f = 220, tipo = 'triangle', d = 0.9, v = 0.12) {
  if (!ligado) return;
  if (!contexto) {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    contexto = new Ctx();
  }
  const o = contexto.createOscillator(); const g = contexto.createGain(); const t = contexto.currentTime;
  o.type = tipo; o.frequency.value = f;
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
  o.connect(g).connect(contexto.destination); o.start(t); o.stop(t + d);
}
