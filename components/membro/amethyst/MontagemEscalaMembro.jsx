'use client';

// Montagem de escala do Portal do Membro = a montagem homologada do Admin 2.0 (EquipeDoShow + MontagemEquipe),
// com as mesmas APIs delegadas (requireScheduleManagerAccess: admin do workspace ou contato com montar escala + agenda geral).
// O CSS do instrumento é todo escopado em .hx-admin e só carrega quando esta peça abre (import dinâmico no modal).
import '../../../app/(admin)/instrumento.css';
import '../../../app/(admin)/instrumento-mapa.css';
import '../../../app/(admin)/instrumento-pecas.css';
import './montagem-membro.css';
import { useEffect, useMemo, useRef } from 'react';
import { X } from 'lucide-react';
import EquipeDoShow from '@/components/escalas/EquipeDoShow';
import { ocupadosDoPortal } from '@/lib/escalas/ocupados-portal.mjs';

export default function MontagemEscalaMembro({ eventId, eventTitle, subtitulo = '', eventos = [], escalas = [], onMudanca, onClose }) {
  const dialogo = useRef(null);
  // Conflito de data: quem já está (confirmado ou aguardando) em outro show no mesmo dia, com a agenda que o portal já tem.
  const ocupados = useMemo(() => ocupadosDoPortal(eventos, escalas, eventId), [eventos, escalas, eventId]);
  useEffect(() => {
    const anterior = document.activeElement; dialogo.current?.focus();
    const tecla = (e) => { if (e.key === 'Escape') onClose?.(); };
    document.addEventListener('keydown', tecla);
    const { overflow } = document.body.style; document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', tecla); document.body.style.overflow = overflow; if (anterior?.focus) anterior.focus(); };
  }, [onClose]);
  return (
    <div className="hx-admin am-montagem" style={{ position: 'fixed', inset: 0, zIndex: 230 }}>
      <div className="hx-montagem" role="dialog" aria-modal="true" aria-labelledby="am-montagem-titulo" ref={dialogo} tabIndex={-1}>
        <header>
          <div className="min-w-0 flex-1">
            <h2 id="am-montagem-titulo" className="truncate">{eventTitle || 'Equipe do show'}</h2>
            {subtitulo ? <p className="truncate">{subtitulo}</p> : null}
          </div>
          <button type="button" className="hx-redondo flex h-11 w-11 flex-none items-center justify-center" aria-label="Fechar montagem da escala" onClick={onClose}><X size={20} aria-hidden="true" /></button>
        </header>
        <div className="hx-montagem-corpo">
          <div className="mx-auto max-w-[1180px]">
            <EquipeDoShow key={eventId} eventId={eventId} hideFinancial ocupados={ocupados} onMudanca={onMudanca} cabecalho={false} linksAdmin={false} />
          </div>
        </div>
      </div>
    </div>
  );
}
