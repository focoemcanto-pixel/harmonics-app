// Motor da cena Cortejo (cliente). Porta do protótipo aprovado: quadros reais decodificados sob demanda,
// mola até o quadro-alvo, cruzamento só entre vizinhos, arraste contínuo que solta no dia mais próximo.
// Orçamento: 7 quadros-chave + janela de ±6 ao redor do alvo (≤19 quadros a 630×945 = 43 MiB, teto do gate 48 MB); quadros distantes são liberados (close()).
// Modo leve (movimento reduzido, Save-Data ou 2g): só quadros-chave, troca por corte.
import { FRAMES, frameUrl, targetFrame, keyFrames, wantedFrames } from '@/lib/membro/cortejo-scene.mjs';

export const DECODE_W = 616, DECODE_H = 924; // 20 residentes × 616×924×4 B = 45,5 MB (teto 48 MB decimal, com folga)

export function prefersLight() {
  if (typeof window === 'undefined') return true;
  const c = navigator.connection;
  return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches || !!(c && (c.saveData || /2g/.test(c.effectiveType || '')));
}

export class CortejoEngine {
  constructor({ onDragStep, onDragEnd } = {}) {
    this.img = new Array(FRAMES).fill(null);
    this.pend = new Set();
    this.pos = 0; this.target = 0; this.raf = 0; this.t = 0;
    this.started = false; this.live = false; this.dragging = false;
    this.onDragStep = onDragStep; this.onDragEnd = onDragEnd;
    this.cleanup = [];
  }

  get light() { return prefersLight(); }
  memory() { return this.img.filter(Boolean).length; }

  mount(section, canvas) {
    this.section = section; this.canvas = canvas; this.live = false;
    const resize = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1); const r = section.getBoundingClientRect();
      if (!r.width) return;
      canvas.width = Math.round(r.width * dpr); canvas.height = Math.round(r.height * dpr); this.live = false; this.request();
    };
    resize();
    const ro = new ResizeObserver(resize); ro.observe(section); this.cleanup.push(() => ro.disconnect());
    const vis = () => { if (!document.hidden) { this.live = false; this.draw(); } };
    document.addEventListener('visibilitychange', vis); this.cleanup.push(() => document.removeEventListener('visibilitychange', vis));
    // arraste no próprio corredor: segue o dedo quadro a quadro
    let x0 = 0, p0 = 0, moved = false, id = null, lastLoad = null;
    const down = e => { if (e.target.closest('button,a,input')) return; id = e.pointerId; x0 = e.clientX; p0 = this.pos; moved = false; };
    const move = e => {
      if (e.pointerId !== id) return; const dx = e.clientX - x0;
      if (!moved && Math.abs(dx) > 8) { moved = true; this.dragging = true; section.setPointerCapture?.(id); section.classList.add('arr'); }
      if (!moved) return;
      if (lastLoad === null || Math.abs(this.pos - lastLoad) > 4) { lastLoad = this.pos; this.target = this.pos; this.load(); }
      const perDay = section.getBoundingClientRect().width * .34;
      this.pos = Math.max(-(FRAMES - 1) / 6, Math.min((FRAMES - 1) * 7 / 6, p0 - dx / perDay * (FRAMES - 1) / 6));
      this.request(); this.onDragStep?.(Math.round(this.pos / (FRAMES - 1) * 6));
    };
    const up = e => {
      if (e.pointerId !== id) return; id = null; lastLoad = null; if (!moved) return;
      this.dragging = false; section.classList.remove('arr');
      const k = Math.round(this.pos / (FRAMES - 1) * 6);
      if (k < 0 || k > 6) this.pos = targetFrame(k < 0 ? 6 : 0); // semana vizinha entra pela borda oposta
      this.onDragEnd?.(k);
    };
    section.addEventListener('pointerdown', down, { passive: true });
    section.addEventListener('pointermove', move, { passive: true });
    section.addEventListener('pointerup', up); section.addEventListener('pointercancel', up);
    this.cleanup.push(() => { section.removeEventListener('pointerdown', down); section.removeEventListener('pointermove', move); section.removeEventListener('pointerup', up); section.removeEventListener('pointercancel', up); });
  }

  // k = índice do dia na semana (0 = segunda). instant: sem animação (primeira montagem, outra semana, modo leve).
  go(k, { instant = false } = {}) {
    this.target = targetFrame(k);
    if (!this.started || instant || this.light) { this.pos = this.target; this.started = true; }
    this.load(); this.request();
  }

  load() {
    // geração: uma carga nova cancela as filas antigas; quadro que chega fora do conjunto atual é liberado na hora
    const g = this.gen = (this.gen || 0) + 1;
    const want = this.want = wantedFrames(this.target, { light: this.light }); const keys = keyFrames();
    this.img.forEach((im, i) => { if (im && !want.has(i)) { im.close?.(); this.img[i] = null; } });
    const queue = [...want].filter(i => !this.img[i] && !this.pend.has(i))
      .sort((a, b) => (keys.includes(b) - keys.includes(a)) || Math.abs(a - this.target) - Math.abs(b - this.target));
    // concorrência global (3), somando gerações: nunca mais de 3 decodificações em voo
    this.active = this.active || 0;
    const one = i => {
      this.pend.add(i);
      return fetch(frameUrl(i)).then(r => r.blob())
        .then(b => createImageBitmap(b, { resizeWidth: DECODE_W, resizeHeight: DECODE_H, resizeQuality: 'high' }))
        .then(im => { if (this.destroyed || !this.want?.has(i) || this.img[i]) { im.close?.(); return; } this.img[i] = im; if (Math.abs(i - this.pos) < 2 || Math.abs(i - this.target) < 1) this.request(); })
        .catch(() => {}).finally(() => this.pend.delete(i));
    };
    const next = () => { while (g === this.gen && this.active < 3 && queue.length) { const i = queue.shift(); if (this.img[i] || this.pend.has(i)) continue; this.active++; one(i).finally(() => { this.active--; this.pump?.(); }); } };
    this.pump = next;
    next();
  }

  request() { if (!this.raf && !this.destroyed) this.raf = requestAnimationFrame(t => this.step(t)); }

  step(t) {
    this.raf = 0; if (!this.canvas?.isConnected) return;
    const dt = Math.min(48, t - (this.t || t)); this.t = t;
    if (!this.dragging) { const d = this.target - this.pos; if (Math.abs(d) < .04) this.pos = this.target; else this.pos += d * (1 - Math.exp(-dt / 120)); }
    this.draw();
    if (this.pos !== this.target || this.dragging) this.request(); else this.t = 0;
  }

  draw() {
    const cv = this.canvas; if (!cv?.width) return; const x = cv.getContext('2d'); const W = cv.width, H = cv.height;
    const f = Math.max(0, Math.min(FRAMES - 1, this.pos)); const a = Math.floor(f), b = Math.ceil(f);
    let ia = this.img[a]; const ib = this.img[b];
    if (!ia) { for (let k = 1; k < 4 && !ia; k++) ia = this.img[a - k] || this.img[a + k]; }
    if (!ia) { const near = keyFrames().reduce((m, i) => Math.abs(i - f) < Math.abs(m - f) ? i : m); ia = this.img[near]; if (!ia) return; }
    const cover = im => { const s = Math.max(W / im.width, H / im.height); const w = im.width * s, h = im.height * s; return [(W - w) / 2, (H - h) * .38, w, h]; };
    x.globalAlpha = 1; x.drawImage(ia, ...cover(ia));
    const fr = f - a; if (ib && ia === this.img[a] && b !== a && fr > .02) { x.globalAlpha = fr; x.drawImage(ib, ...cover(ib)); x.globalAlpha = 1; }
    this.section?.style.setProperty('--pz', (f / (FRAMES - 1)).toFixed(3));
    if (!this.live) { this.live = true; cv.classList.add('on'); }
  }

  destroy() {
    this.destroyed = true; if (this.raf) cancelAnimationFrame(this.raf);
    this.cleanup.forEach(fn => fn()); this.cleanup = [];
    this.img.forEach(im => im?.close?.()); this.img.fill(null);
  }
}
