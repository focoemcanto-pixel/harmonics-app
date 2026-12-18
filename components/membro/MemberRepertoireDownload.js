'use client';

import { useEffect, useRef, useState } from 'react';
import { nativeRepertoireDownload, prepareRepertoirePdf } from '@/lib/membro/repertoire-download.mjs';

const buttonClass = 'flex min-h-11 w-full items-center justify-center touch-manipulation rounded-[14px] border border-white/10 bg-[#241b3d] px-4 py-3 text-[14px] font-black text-white disabled:opacity-50';

export default function MemberRepertoireDownload({ item, onPreview }) {
  const [state, setState] = useState({ phase: 'idle' });
  const request = useRef(null);
  const objectUrl = useRef('');
  const native = nativeRepertoireDownload(item, process.env.NEXT_PUBLIC_SUPABASE_URL);

  useEffect(() => () => {
    request.current?.abort();
    if (objectUrl.current) URL.revokeObjectURL(objectUrl.current);
  }, []);

  function canShareFile(file) {
    try { return typeof navigator.share === 'function' && typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] }); }
    catch { return false; }
  }

  async function shareFile(file) {
    try { await navigator.share({ files: [file], title: file.name }); }
    catch (error) {
      if (error?.name !== 'AbortError') setState(s => ({ ...s, message: 'O compartilhamento não abriu. Use a opção alternativa abaixo.' }));
    }
  }

  async function prepare() {
    if (request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setState({ phase: 'loading' });
    try {
      const result = await prepareRepertoirePdf(item, { origin: window.location.origin, signal: controller.signal });
      if (controller.signal.aborted) return;
      const file = new File([result.bytes], result.filename, { type: 'application/pdf' });
      if (objectUrl.current) URL.revokeObjectURL(objectUrl.current);
      objectUrl.current = URL.createObjectURL(file);
      const shareable = canShareFile(file);
      setState({ phase: 'ready', file, href: objectUrl.current, shareable });
      // The iOS share sheet must be invoked from a live gesture. If the fetch took
      // too long, keep an explicit Save button instead of silently losing the tap.
      if (shareable && navigator.userActivation?.isActive === true) void shareFile(file);
      else if (!shareable && !/iPad|iPhone|iPod/.test(navigator.userAgent) && !(navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) {
        const link = document.createElement('a');
        link.href = objectUrl.current;
        link.download = file.name;
        document.body.appendChild(link);
        link.click();
        link.remove();
      }
    } catch {
      if (!controller.signal.aborted) setState({ phase: 'error', message: 'Não foi possível preparar o PDF para salvar. Tente novamente ou use a opção alternativa.' });
    } finally {
      if (request.current === controller) request.current = null;
    }
  }

  return <div className="grid gap-2">
    {state.phase === 'ready' ? (
      <>
        {state.shareable ? <button type="button" className={buttonClass} onClick={() => shareFile(state.file)}>Salvar / compartilhar PDF</button> : <a className={buttonClass} href={state.href} download={state.file.name}>Salvar PDF</a>}
        <p role="status" className="px-2 text-center text-xs leading-5 text-violet-200">PDF pronto. No iPhone, escolha Salvar em Arquivos ou Compartilhar.</p>
        {state.shareable && <a className={buttonClass} href={state.href} download={state.file.name}>Download alternativo</a>}
      </>
    ) : <button type="button" className={buttonClass} onClick={prepare} disabled={!item?.repertorioPdfUrl || state.phase === 'loading'}>{state.phase === 'loading' ? 'Preparando PDF…' : state.phase === 'error' ? 'Tentar baixar novamente' : 'Baixar PDF'}</button>}
    {state.message && <p role="alert" className="px-2 text-center text-xs leading-5 text-amber-200">{state.message}</p>}
    {state.phase === 'error' && (native ? <a className={buttonClass} href={native.href} download={native.filename} referrerPolicy="no-referrer">Download alternativo</a> : <button type="button" className={buttonClass} onClick={onPreview}>Abrir PDF para salvar pelo navegador</button>)}
  </div>;
}
