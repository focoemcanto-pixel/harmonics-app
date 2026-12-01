import { Radio } from 'lucide-react';
export default function Loading(){
 return <main className="min-h-[100dvh] bg-[#0a0810] text-[#f6f1ff] p-3 pt-[calc(16px+env(safe-area-inset-top))]">
  <div className="mx-auto max-w-6xl">
   <div className="flex items-center gap-2 text-xs font-semibold tracking-[.18em] text-violet-300"><Radio size={18}/> HARMONICS LIVE</div>
   <div role="status" className="mt-4 text-sm text-white/60">Abrindo performance…</div>
   <div aria-hidden="true" className="mt-4 space-y-3 motion-safe:animate-pulse"><div className="h-32 rounded-2xl bg-white/5"/><div className="h-72 rounded-2xl bg-white/5"/><div className="h-14 rounded-2xl bg-white/5"/></div>
  </div>
 </main>;
}
