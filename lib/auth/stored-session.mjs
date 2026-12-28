// Sessão guardada neste aparelho (cookie do @supabase/ssr: "sb-<projeto>-auth-token", às vezes em pedaços .0, .1…,
// com o prefixo "base64-"). Sem dependências: o AuthContext usa em todas as telas.
// Serve para saber de quem ela é sem depender da rede e para apagá-la quando o "sair" não alcança o servidor.
const NAME = /^(sb-[^=;\s]+-auth-token)(?:\.(\d+))?$/;
const parts = (cookie) => String(cookie || '').split(';').map((c) => c.trim()).filter(Boolean).map((c) => { const i = c.indexOf('='); return i < 0 ? [c, ''] : [c.slice(0, i), c.slice(i + 1)]; });
const decode = (v) => { try { return decodeURIComponent(v); } catch { return v; } };
// Sem Buffer: no navegador o compilador troca Buffer por uma cópia que não entende base64url (a leitura falhava calada).
const fromB64 = (v) => { try { const bin = atob(v.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (v.length % 4)) % 4)); return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0))); } catch { return ''; } };

// Id da conta dona da sessão guardada, ou null se não houver uma legível.
export function storedSessionUserId(cookie) {
  const groups = new Map();
  for (const [name, value] of parts(cookie)) { const m = name.match(NAME); if (!m) continue; const g = groups.get(m[1]) || []; g.push([m[2] === undefined ? -1 : Number(m[2]), decode(value)]); groups.set(m[1], g); }
  for (const g of groups.values()) {
    const whole = g.find(([i]) => i < 0)?.[1] ?? g.filter(([i]) => i >= 0).sort((a, b) => a[0] - b[0]).map(([, v]) => v).join('');
    const text = whole.startsWith('base64-') ? fromB64(whole.slice(7)) : whole;
    try { const id = JSON.parse(text)?.user?.id; if (typeof id === 'string' && id) return id; } catch { /* outro formato: não serve */ }
  }
  return null;
}

// Apaga a sessão guardada (com os pedaços e o verificador do login), sem precisar do servidor.
export function forgetStoredSession(doc = typeof document === 'undefined' ? null : document) {
  if (!doc) return [];
  const names = parts(doc.cookie).map(([n]) => n).filter((n) => /^sb-[^=;\s]+-auth-token/.test(n));
  for (const n of names) doc.cookie = `${n}=; Max-Age=0; path=/; SameSite=Lax`;
  return names;
}
