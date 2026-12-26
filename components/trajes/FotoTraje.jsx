'use client';

import { useRef } from 'react';
import { situacaoFoto } from '@/lib/outfits/outfit-view.mjs';

const TEXTO = { vazia: 'Sem foto', pedido: 'Na fila do gerador', pendente: 'Espera a sua aprovação', aprovada: 'Os membros já veem' };

export default function FotoTraje({ palette, kind, nome, ocupado, aoAgir }) {
  const s = situacaoFoto(palette, kind); const arquivo = useRef(null); const de = `${nome.toLowerCase()} de ${palette.name}`;
  const enviar = <button type="button" className="hx-liga" disabled={ocupado} onClick={() => arquivo.current?.click()} aria-label={`Enviar foto: ${de}`}>Enviar foto</button>;
  return (
    <figure className="hx-tr-foto" data-estado={s.estado} aria-busy={ocupado || undefined}>
      {s.url
        // eslint-disable-next-line @next/next/no-img-element -- link assinado e temporário do armazenamento privado
        ? <img src={s.url} alt={`Referência de traje ${de}`} loading="lazy" decoding="async" />
        : <span className="hx-tr-semfoto" aria-hidden="true"><svg viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M24 17v-3a4 4 0 1 0-4-4" /><path d="M24 17 5 31c-2 1.500-1 5 2 5h34c3 0 4-3.500 2-5L24 17Z" /></svg></span>}
      <figcaption>
        <b>{nome}</b>
        <span data-tom={s.estado}>{TEXTO[s.estado]}</span>
        {s.aprovada && s.estado !== 'aprovada' ? <span>Até lá, os membros veem a foto anterior.</span> : null}
      </figcaption>
      <div className="hx-tr-atos">
        {s.estado === 'pendente' ? <>
          <button type="button" className="hx-laca hx-bt" disabled={ocupado} onClick={() => aoAgir('approve', kind, s.pendente)} aria-label={`Aprovar foto: ${de}`}>Aprovar</button>
          <button type="button" className="hx-tecla hx-bt" disabled={ocupado} onClick={() => aoAgir('reject', kind, s.pendente)} aria-label={`Recusar foto: ${de}`}>Recusar</button>
        </> : null}
        {s.estado === 'vazia' ? <><button type="button" className="hx-tecla hx-bt" disabled={ocupado} onClick={() => aoAgir('gerar', kind)} aria-label={`Gerar referência: ${de}`}>Gerar referência</button>{enviar}</> : null}
        {s.estado === 'pedido' ? <>{enviar}<button type="button" className="hx-liga" disabled={ocupado} onClick={() => aoAgir('cancel', kind, s.pedido)} aria-label={`Cancelar pedido: ${de}`}>Cancelar pedido</button></> : null}
        {s.estado === 'aprovada' ? <><button type="button" className="hx-liga" disabled={ocupado} onClick={() => aoAgir('gerar', kind)} aria-label={`Gerar outra referência: ${de}`}>Gerar outra</button>{enviar}<button type="button" className="hx-liga perigo" disabled={ocupado} onClick={() => aoAgir('retirar', kind, s.aprovada)} aria-label={`Tirar do ar: ${de}`}>Tirar do ar</button></> : null}
      </div>
      <input ref={arquivo} type="file" accept="image/jpeg,image/png,image/webp,image/heic" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) aoAgir('enviar', kind, s.pedido, f); }} />
    </figure>
  );
}
