import {notFound} from 'next/navigation';
import {shareMetadata,repertoirePdfPath,repertoireDownloadPath} from '@/lib/share/preview.mjs';
export const dynamic='force-dynamic';
export const metadata={...shareMetadata('pdf'),referrer:'no-referrer'};
// Presentation only; the existing PDF proxy remains the source of access validation.
export default async function SharedRepertoirePdfPage({params}){
  const {token}=await params,href=repertoirePdfPath(token);
  if(!href)notFound();
  return <main className="min-h-[100dvh] bg-[#120d20] px-5 py-12 text-white flex items-center justify-center">
    <section className="w-full max-w-lg overflow-hidden rounded-[28px] border border-violet-200/15 bg-[#211630] shadow-2xl">
      <div className="flex flex-col items-center gap-4 bg-gradient-to-br from-[#281b40] to-[#48316b] px-6 py-12 text-center">
        <span className="text-sm font-bold tracking-[.18em] text-violet-200">HARMONICS</span>
        <span aria-hidden="true" className="grid h-20 w-20 place-items-center rounded-full border border-violet-200/30 bg-white/10 text-5xl">♫</span>
        <h1 className="text-3xl font-black">PDF do repertório</h1>
        <p className="text-sm leading-relaxed text-violet-100">Acesse o documento musical do evento pelo link compartilhado com você.</p>
      </div>
      <div className="space-y-3 p-6">
        <a href={href} referrerPolicy="no-referrer" className="flex min-h-12 items-center justify-center rounded-xl bg-violet-600 px-5 py-3 text-center text-sm font-bold text-white">Visualizar PDF</a>
        <a href={repertoireDownloadPath(href)} download="repertorio-harmonics.pdf" referrerPolicy="no-referrer" className="flex min-h-12 items-center justify-center rounded-xl border border-violet-200/30 px-5 py-3 text-center text-sm font-bold text-white">Baixar PDF</a>
        <p className="text-center text-xs text-white/60">O documento continua sujeito às regras de acesso do link original.</p>
      </div>
    </section>
  </main>;
}
