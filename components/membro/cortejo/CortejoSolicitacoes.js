'use client';

// Solicitações · convite lacrado. Mesmos props e ações da MembroSolicitacoesTab (aceitar/recusar pela API atual).
// O selo e o voo do cartão são só a resposta visual; o efeito real (e o erro) vem de onAccept/onDecline.
import { useEffect, useRef } from 'react';
import { Bell, Check, MapPin } from 'lucide-react';
import { addHoursToTime, formatDateBR } from '../../../lib/membro/membro-invites';
import { prefersLight } from './cortejo-engine';

const WEEK = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const todayIso = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Bahia' }).format(new Date());

function Envelope({ item, first, onAccept, onDecline, loadingKey }) {
  const ref = useRef(null), anims = useRef([]);
  const keyAccept = `${item.id}:accept`, keyDecline = `${item.id}:decline`;
  const busy = Boolean(loadingKey);
  const past = item.eventDate && item.eventDate < todayIso();
  const wd = item.eventDate ? WEEK[new Date(item.eventDate + 'T12:00:00Z').getUTCDay()] : '';
  // se a resposta falhar, o cartão volta ao estado lacrado
  useEffect(() => { if (!loadingKey && ref.current?.dataset.r) { anims.current.forEach(a => a.cancel()); anims.current = []; delete ref.current.dataset.r; } }, [loadingKey]);
  const respond = ok => {
    const card = ref.current;
    if (ok) onAccept(item); else onDecline(item);
    if (!card || prefersLight() || !card.animate) return;
    card.dataset.r = ok ? 'sim' : 'nao';
    if (navigator.vibrate) navigator.vibrate(ok ? 18 : 8);
    if (!ok) { anims.current.push(card.animate([{ transform: 'none', opacity: 1 }, { transform: 'perspective(800px) rotateX(-14deg) translateY(14px) scale(.96)', opacity: .35 }], { duration: 420, easing: 'cubic-bezier(.4,0,.6,1)', fill: 'forwards' })); return; }
    const target = document.querySelector('[data-am-nav="escalas"]');
    const r = card.getBoundingClientRect(), t = target ? target.getBoundingClientRect() : r;
    const dx = t.left + t.width / 2 - (r.left + r.width / 2), dy = t.top + t.height / 2 - (r.top + r.height / 2);
    anims.current.push(card.animate([{ transform: 'none', opacity: 1, offset: 0 }, { transform: 'none', opacity: 1, offset: .45 }, { transform: `translate(${dx * .3}px,${dy * .3}px) scale(.7) rotate(-3deg)`, opacity: 1, offset: .7 }, { transform: `translate(${dx}px,${dy}px) scale(.08) rotate(-8deg)`, opacity: .2 }], { duration: 1160, easing: 'cubic-bezier(.5,0,.3,1)', fill: 'forwards' }));
  };
  return <article ref={ref} className={'am-conv' + (first ? '' : ' am-conv-s')} data-id={item.id} aria-busy={busy || undefined}>
    <div className="am-env" aria-hidden="true"><b className="am-h">H</b></div>
    <div className="am-cc">
      <p className="am-sit"><span className="sit" data-c="convite"><Bell className="ic" aria-hidden="true" /><span className="am-pend">Pendente</span><span className="am-acc"><Check className="ic" aria-hidden="true" />Aceito</span></span><small>Enviado em {item.sentAt ? new Date(item.sentAt).toLocaleDateString('pt-BR') : '—'}</small></p>
      <h2>{item.clientName}</h2>
      {item.suggestedRoleName ? <p className="am-fn"><span>Sua função: <b>{item.suggestedRoleName}</b></span></p> : null}
      <dl className="am-fatos">
        <div><dt>Data</dt><dd>{wd ? wd + ', ' : ''}{formatDateBR(item.eventDate)}</dd></div>
        <div><dt>Horário</dt><dd>{String(item.eventTime || '--:--').slice(0, 5)}</dd></div>
        <div><dt>Chegada</dt><dd>{addHoursToTime(item.eventTime, -2) || '—'}</dd></div>
        <div><dt>Formação</dt><dd>{item.formation || '—'}</dd></div>
      </dl>
      <p className="am-lug"><MapPin className="ic" aria-hidden="true" /><span>{item.locationName || '—'}</span></p>
      {item.instruments ? <p className="am-ins"><small>Instrumentos esperados</small>{item.instruments}</p> : null}
      {past ? <p className="am-nota">A data deste evento já passou.</p> : null}
      <div className="am-resp">
        <button type="button" className="am-b1" onClick={() => respond(true)} disabled={busy} aria-busy={loadingKey === keyAccept || undefined}><Check className="ic" aria-hidden="true" />{loadingKey === keyAccept ? 'Aceitando…' : 'Aceitar'}</button>
        <button type="button" className="am-b3" onClick={() => respond(false)} disabled={busy} aria-busy={loadingKey === keyDecline || undefined}>{loadingKey === keyDecline ? 'Recusando…' : 'Recusar'}</button>
      </div>
    </div>
  </article>;
}

export default function CortejoSolicitacoes({ pendentes = [], onAccept, onDecline, loadingKey }) {
  return <section className="am-pad am-aba" aria-labelledby="am-conv-h">
    <header className="am-cab"><p className="am-sob">Solicitações</p><h1 id="am-conv-h">Convites</h1>{pendentes.length ? <p>{pendentes.length} aguardando sua resposta</p> : null}</header>
    {pendentes.length ? pendentes.map((item, i) => <Envelope key={item.id} item={item} first={i === 0} onAccept={onAccept} onDecline={onDecline} loadingKey={loadingKey} />)
      : <div className="am-vz"><span className="am-env am-env-v" aria-hidden="true"><b className="am-h">H</b></span><p><b>Nenhuma solicitação pendente</b></p><p>Quando você receber novos convites de escala, eles aparecem aqui.</p></div>}
  </section>;
}
