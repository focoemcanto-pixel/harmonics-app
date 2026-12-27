'use client';

import EventoEscalaTab from '@/components/eventos/EventoEscalaTab';
import MontagemEquipe from '@/components/escalas/MontagemEquipe';

// Mesma lógica de escala do evento (carregar, sugerir, salvar, enviar convites), com a tela do Admin.
export default function EquipeDoShow({ eventId, hideFinancial = false, ocupados, onMudanca, funcaoInicial = '', cabecalho = true, linksAdmin = true }) {
  return (
    <EventoEscalaTab
      eventId={eventId}
      hideFinancial={hideFinancial}
      renderTela={(tela) => <MontagemEquipe tela={tela} ocupados={ocupados} onMudanca={onMudanca} funcaoInicial={funcaoInicial} cabecalho={cabecalho} linksAdmin={linksAdmin} />}
    />
  );
}
