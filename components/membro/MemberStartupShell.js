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
 return <main aria-busy={!error} className="relative flex min-h-[100dvh] items-center justify-center overflow-hidden bg-[#050814] px-6 text-white">
  <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_28%,rgba(124,58,237,.28),transparent_34%),radial-gradient(circle_at_50%_78%,rgba(59,130,246,.12),transparent_32%)]"/>
  <div className="relative flex w-full max-w-[430px] flex-col items-center text-center">
   <div className="relative flex h-28 w-28 items-center justify-center"><div className="absolute inset-2 rounded-full border border-violet-400/20 motion-safe:animate-ping [animation-duration:2.4s]"/><div className="relative flex h-20 w-20 items-center justify-center rounded-full border border-white/10 bg-black shadow-[0_20px_55px_rgba(124,58,237,.28)]"><span className="font-serif text-[38px] italic">H</span></div></div>
   <div className="mt-7 rounded-full border border-violet-300/20 bg-violet-500/10 px-4 py-2 text-[11px] font-black uppercase tracking-[.18em] text-violet-200">Harmonics {live?'Live':'Member'}</div>
   <h1 className="mt-6 text-[30px] font-black tracking-tight">{error?'Não foi possível abrir':live?'Preparando seu palco':'Preparando sua agenda'}</h1>
   <p role={error?'alert':'status'} className="mt-3 max-w-[320px] text-sm leading-6 text-white/60">{error||(live?'Sincronizando roteiro, letras, cifras e referências.':(first?'Só um instante, '+first+'. ':'')+'Organizando seus eventos e repertórios.')}</p>
   {!error&&<div className="mt-8 h-1.5 w-44 overflow-hidden rounded-full bg-white/10"><div className="h-full w-2/3 rounded-full bg-violet-400 motion-safe:animate-pulse"/></div>}
   {error&&<div className="mt-6 flex gap-3"><button onClick={onRetry} className="rounded-xl bg-violet-600 px-5 py-3 font-semibold">Tentar novamente</button>{onBack&&<button onClick={onBack} className="rounded-xl border border-white/15 px-5 py-3">Voltar</button>}</div>}
  </div>
 </main>;
}
