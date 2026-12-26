import CortejoAbertura from './cortejo/CortejoAbertura';
// Server-compatible, non-sensitive skeleton. No invented counts, data or user identity
// before the member access check. Shared between Suspense and authenticated data loading.
const titles={home:'Início',pendentes:'Solicitações',escalas:'Agenda',repertorios:'Repertórios',perfil:'Perfil'};
const bar='rounded-md bg-white/10';
function PlaceholderContent({section,memberName,embedded}){
  const first=String(memberName||'').trim().split(/\s+/)[0];
  return <section aria-busy="true" aria-label="Sincronização do painel" className="space-y-4" data-member-startup-shell>
    <header className="space-y-2">
      <p className="text-[11px] font-bold uppercase tracking-[.14em] text-violet-200/70">Harmonics Member</p>
      <h1 className="text-[28px] font-black tracking-tight text-white">{embedded&&first&&section==='home'?'Olá, '+first+'!':titles[section]||'Harmonics'}</h1>
      <p role="status" className="flex items-center gap-2 text-xs text-white/60"><span className="h-2 w-2 rounded-full bg-violet-400 motion-safe:animate-pulse"/> {embedded?'Sincronizando suas informações…':'Validando acesso…'}</p>
    </header>
    <div aria-hidden="true" className="grid grid-cols-3 gap-2 motion-safe:animate-pulse">
      {Array.from({length:3},(_,i)=><div key={i} className="space-y-3 rounded-2xl border border-white/10 bg-[#20182e] p-3"><div className={bar+' h-4 w-4'}/><div className={bar+' h-7 w-10 max-w-full'}/><div className={bar+' h-2 w-4/5'}/></div>)}
    </div>
    <div aria-hidden="true" className="space-y-4 rounded-[24px] border border-violet-300/15 bg-[#20172f] p-5 motion-safe:animate-pulse">
      <div className={bar+' h-5 w-1/3'}/><div className={bar+' h-7 w-4/5'}/><div className={bar+' h-4 w-2/3'}/><div className={bar+' h-12 w-full'}/>
    </div>
    <div aria-hidden="true" className="space-y-3 rounded-[22px] border border-white/10 bg-[#171324] p-4 motion-safe:animate-pulse"><div className={bar+' h-4 w-1/3'}/><div className={bar+' h-10 w-full'}/><div className={bar+' h-10 w-full'}/></div>
  </section>;
}
export default function MemberStartupShell({embedded=false,section='home',memberName=''}){
  if(embedded)return <PlaceholderContent embedded section={section} memberName={memberName}/>;
  return <MemberAnimatedStartup memberName={memberName}/>;
}

export function MemberAnimatedStartup({live=false,memberName='',error='',onRetry,onBack}){
 const first=String(memberName||'').trim().split(/\s+/)[0];
 return <CortejoAbertura label={live?'Harmonics Live':'Harmonics Member'} title={live?'Preparando seu palco':'Preparando sua agenda'}
  message={live?'Sincronizando roteiro, letras, cifras e referências.':(first?'Só um instante, '+first+'. ':'')+'Organizando seus eventos e repertórios.'}
  elapsedMs={typeof performance!=='undefined'&&typeof window!=='undefined'?performance.now():0} error={error} onRetry={onRetry} onBack={onBack}/>;
}
