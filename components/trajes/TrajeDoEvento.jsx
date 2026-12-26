'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { useAppToast } from '@/components/ui/ToastProvider';
import Arara from './Arara';
import { pedir } from './api';

const VAZIO = { palette_id: null, mode: 'obrigatorio', instructions: '' };
const MODOS = [['obrigatorio', 'Obrigatório', 'O músico vai com este traje.'], ['referencia', 'Referência', 'Serve de inspiração.']];

// Traje do evento, dentro do formulário. Tem o próprio botão de salvar porque grava à parte do evento.
export default function TrajeDoEvento({ eventId }) {
  const [paletas, setPaletas] = useState(null); const [salvo, setSalvo] = useState(VAZIO); const [f, setF] = useState(VAZIO);
  const [erro, setErro] = useState(''); const [salvando, setSalvando] = useState(false); const toast = useAppToast();
  const carregar = useCallback(async (vivo = () => true) => {
    setErro('');
    try {
      const [b, e] = await Promise.all([pedir('/api/outfits/palettes'), pedir(`/api/events/${eventId}/outfit`)]); if (!vivo()) return;
      const o = e.outfit ? { palette_id: e.outfit.palette_id, mode: e.outfit.mode, instructions: e.outfit.instructions || '' } : VAZIO; setPaletas(b.palettes); setSalvo(o); setF(o);
    } catch (x) { if (vivo()) setErro(x.message); }
  }, [eventId]);
  useEffect(() => { if (!eventId) return undefined; let v = true; carregar(() => v); return () => { v = false; }; }, [eventId, carregar]);

  async function gravar(corpo) {
    setSalvando(true); setErro('');
    try { const { outfit } = await pedir(`/api/events/${eventId}/outfit`, 'PUT', corpo); const o = outfit ? { palette_id: outfit.palette_id, mode: outfit.mode, instructions: outfit.instructions || '' } : VAZIO; setSalvo(o); setF(o); toast.success(outfit ? 'Traje do evento salvo.' : 'Evento sem traje definido.'); }
    catch (e) { setErro(e.message); } finally { setSalvando(false); }
  }
  const mudou = JSON.stringify(f) !== JSON.stringify(salvo); const arquivada = f.palette_id && paletas && !paletas.some((p) => p.id === f.palette_id);
  return (
    <section className="hx-tr hx-tr-evento" aria-labelledby="traje-do-evento">
      <h4 id="traje-do-evento">Traje dos músicos</h4>
      {!eventId ? <p>Salve o evento primeiro. Depois é só escolher o traje aqui.</p> : null}
      {eventId && !paletas && !erro ? <div aria-busy="true"><Arara rotulo="Carregando combinações" itens={[]} vazia /></div> : null}
      {paletas ? paletas.length || f.palette_id ? <>
        {paletas.length ? <Arara rotulo="Escolher combinação" itens={paletas} valor={f.palette_id} aoEscolher={(id) => setF((x) => ({ ...x, palette_id: id }))} /> : null}
        {arquivada ? <p>A combinação deste evento saiu da arara, mas continua valendo aqui.</p> : null}
        {f.palette_id ? <>
          <fieldset className="hx-tr-modo"><legend>Como o músico deve ler</legend>
            {MODOS.map(([v, nome, ajuda]) => <label key={v} className="hx-tr-op"><input type="radio" name="traje-modo" checked={f.mode === v} onChange={() => setF((x) => ({ ...x, mode: v }))} /><span><b>{nome}</b><small>{ajuda}</small></span></label>)}
          </fieldset>
          <label className="hx-campo">Instruções deste evento<textarea rows={2} maxLength={1000} placeholder="Ex.: sem gravata, sapato fechado" value={f.instructions} onChange={(e) => setF((x) => ({ ...x, instructions: e.target.value }))} /></label>
        </> : null}
        <div className="hx-acoes">
          {mudou && f.palette_id ? <button type="button" className="hx-tecla hx-bt" disabled={salvando} onClick={() => gravar(f)}>{salvando ? 'Salvando…' : 'Salvar traje'}</button> : null}
          {!mudou && salvo.palette_id ? <span className="hx-tr-ok" role="status">Traje salvo</span> : null}
          {salvo.palette_id ? <button type="button" className="hx-liga perigo" disabled={salvando} onClick={() => gravar({ palette_id: null })}>Tirar o traje</button> : null}
          <Link className="hx-liga" href="/configuracoes/trajes">Abrir a arara</Link>
        </div>
      </> : <p>Nenhuma combinação cadastrada. <Link className="hx-liga" href="/configuracoes/trajes">Montar a arara</Link></p> : null}
      {erro ? <p className="hx-aviso erro" role="alert">{erro}{paletas ? null : <> <button type="button" className="underline" onClick={() => carregar()}>Tentar de novo</button></>}</p> : null}
    </section>
  );
}
