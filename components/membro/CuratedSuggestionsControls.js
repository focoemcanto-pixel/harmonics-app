'use client';

import { useCallback, useEffect, useState } from 'react';
import { curatedSongSnapshot, momentKey } from '@/lib/sugestoes/curated-repertoire.mjs';

const endpoint = '/api/admin/suggestions/curated';
function snapshotFor(row) {
  return curatedSongSnapshot({...row, song_name:row.song_name || row.musica,
    moment:row.moment || row.momento, who_enters:row.who_enters || row.quemEntra,
    reference_link:row.reference_link || row.referencia});
}
const norm = (value) => String(value || '').trim().toLowerCase();
function isSaved(row, entries) {
  const s = snapshotFor(row);
  if (!s) return false;
  return entries.some((e) => momentKey(e.moment?.name) === momentKey(s.moment)
    && (s.youtube_id ? e.youtube_id === s.youtube_id : !e.youtube_id
      && norm(e.title) === norm(s.title) && norm(e.artist) === norm(s.artist)));
}
async function request(method = 'GET', body) {
  const response = await fetch(endpoint, {method, credentials:'same-origin', cache:'no-store',
    ...(body ? {headers:{'Content-Type':'application/json'},body:JSON.stringify(body)} : {})});
  const data = await response.json();
  if (!response.ok || !data.ok) throw new Error(data.error || 'Falha ao atualizar sugestões.');
  return data;
}
export function useCuratedSuggestions(enabled) {
  const [data,setData] = useState(null);
  const [error,setError] = useState('');
  const [busy,setBusy] = useState(false);
  const reload = useCallback(async () => {
    try { const next = await request(); setData(next); setError(''); }
    catch(e) { setError(e.message); }
  }, []);
  useEffect(() => { if (enabled) reload(); else setData(null); }, [enabled,reload]);
  async function add(row) {
    if (busy) return;
    setBusy(true); setError('');
    try { await request('POST',{repertoire_item_id:row.id || row.repertoire_item_id}); await reload(); }
    catch(e) { setError(e.message); }
    finally { setBusy(false); }
  }
  async function toggle(key) {
    if (!data?.settings || busy) return;
    setBusy(true); setError('');
    try { await request('PATCH',{...data.settings,[key]:!data.settings[key]}); await reload(); }
    catch(e) { setError(e.message); }
    finally { setBusy(false); }
  }
  return {data,error,busy,add,toggle,reload};
}
export function CuratedCatalogSettings({control}) {
  return <section className="mb-4 space-y-3 rounded-2xl border border-violet-300/20 bg-[#241b3d] p-4">
    <div className="flex items-center justify-between gap-2"><h3 className="font-black text-white">Banco de sugestões</h3><span className="text-xs text-violet-200">{control.data?.entries?.length ?? '—'} seleções</span></div>
    {control.data ? [['curated_enabled','Novo acervo curado'],['legacy_enabled','Banco antigo (preservado)']].map(([key,label]) =>
      <label key={key} className="flex items-center justify-between gap-3 text-sm text-white/85">
        {label}<input type="checkbox" className="h-5 w-5 accent-violet-500" checked={control.data.settings[key]} disabled={control.busy} onChange={()=>control.toggle(key)} />
      </label>) : <button type="button" onClick={control.reload} className="text-sm text-violet-200">Carregar configuração</button>}
    {control.error ? <p role="alert" className="text-xs text-red-200">{control.error}</p> : null}
  </section>;
}
export function AddCuratedSong({row,control}) {
  const snapshot = snapshotFor(row);
  if (!(row.id || row.repertoire_item_id) || !snapshot) return null;
  const saved = isSaved(row,control.data?.entries || []);
  return <button type="button" disabled={saved || control.busy || !control.data}
    onClick={()=>control.add(row)}
    className="mt-3 flex min-h-10 w-full items-center justify-center gap-2 rounded-xl border border-violet-300/20 bg-violet-400/10 px-3 py-2 text-xs font-bold text-violet-100 disabled:opacity-60">
    {saved ? '✓ Adicionada às sugestões' : '+ Adicionar ao banco de sugestões'}
    <span className="text-white/55">· {snapshot.moment}</span>
  </button>;
}
