'use client';

import { useState } from 'react';
import { Field, Input, Select } from '../admin/AdminFormPrimitives';
import ExternalContractImportModal from './ExternalContractImportModal';
import TrajeDoEvento from '@/components/trajes/TrajeDoEvento';

const ENABLE_CONTRACT_IMPORT_UI = true;
const PASSOS = [['cliente', 'Cliente'], ['evento', 'Evento'], ['operacao', 'Formação'], ['custos', 'Custos']];

function Folha({ visivel, title, children }) {
  return <section hidden={!visivel} aria-label={title} className="pb-4 pt-5"><h3 className="mb-4 text-[22px] font-semibold">{title}</h3>{children}</section>;
}

function EventOnboardingGuideCard() {
  return (
    <aside className="fixed bottom-[calc(env(safe-area-inset-bottom,0px)+80px)] md:bottom-4 left-1/2 z-[9999] w-[calc(100vw-1.5rem)] max-w-[420px] -translate-x-1/2 rounded-[20px] border border-violet-200 bg-white/95 p-4 shadow-[0_20px_45px_rgba(76,29,149,0.28)] backdrop-blur md:bottom-6 md:left-auto md:right-6 md:w-[400px] md:translate-x-0">
      <div className="text-[11px] font-extrabold uppercase tracking-[0.08em] text-violet-700">
        Guia · Criar evento operacional
      </div>
      <h4 className="mt-1 text-[17px] font-black text-[#0f172a]">
        Complete estes passos para concluir o evento
      </h4>
      <ol className="mt-3 list-decimal space-y-1 pl-5 text-[14px] font-semibold text-[#334155]">
        <li>Preencha o nome do cliente.</li>
        <li>Escolha o tipo de evento.</li>
        <li>Preencha data, hora e local.</li>
        <li>Escolha formação e instrumentos.</li>
        <li>Revise os dados financeiros.</li>
        <li>Clique em Criar evento.</li>
      </ol>
    </aside>
  );
}

export default function EventosFormularioTab({
  editandoId,
  contatos,
  form,
  handleFormChange,
  aplicarAutomaticosDaFormacao,
  financial,
  salvarEvento,
  cancelarEdicao,
  salvando,
  EVENT_TYPES,
  FORMATIONS,
  formatPhoneDisplay,
  toast,
  guideEnabled = false,
  guideReady = false,
}) {
  const [importOpen, setImportOpen] = useState(false);
  const [passo, setPasso] = useState('cliente');
  const indice = PASSOS.findIndex(([id]) => id === passo);
  // O guia destaca campos de todas as folhas: com ele ligado, nada fica escondido.
  const ve = (id) => guideEnabled || passo === id;
  const tituloPrincipal = editandoId ? 'Editar evento' : 'Novo evento';


  return (
    <div className="hx-balcao">
      {guideEnabled ? (
        <p role="status" className="hx-aviso lg:col-span-full">
          {guideReady ? 'Guia de evento reaberto: siga os campos destacados para refazer o fluxo.' : 'Preparando guia de evento...'}
        </p>
      ) : null}
      <section className="hx-comanda" aria-label={tituloPrincipal}>
        <nav aria-label="Etapas" style={{ gridTemplateColumns: 'repeat(4,1fr)' }}>
          {PASSOS.map(([id, nome], i) => <button key={id} type="button" aria-current={passo === id ? 'step' : undefined} onClick={() => setPasso(id)}><b>{i + 1}</b>{nome}</button>)}
        </nav>

        <Folha visivel={ve('cliente')} title="Contratante e contato">
          <div className="grid grid-cols-2 gap-x-3 gap-y-4">
            <div className="col-span-2"><Field label="Contato salvo">
              <Select
                value={form.client_contact_id || ''}
                onChange={(e) => {
                  const selected = contatos.find(
                    (c) => String(c.id) === String(e.target.value)
                  );

                  handleFormChange('client_contact_id', e.target.value);
                  handleFormChange('client_name', selected?.name || '');
                  handleFormChange('whatsapp_name', selected?.name || '');
                  handleFormChange('whatsapp_phone', selected?.phone || '');
                  handleFormChange('guests_emails', selected?.email || '');
                }}
              >
                <option value="">Selecione um contato</option>
                {contatos.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} {c.phone ? `• ${formatPhoneDisplay(c.phone)}` : ''}
                  </option>
                ))}
              </Select>
            </Field></div>

            <Field label="Nome do cliente">
              <div
                data-guide-target="event-client-name"
                className={guideEnabled ? 'rounded-[14px] ring-4 ring-violet-400 ring-offset-4' : ''}
              >
              <Input
                aria-label="Nome do cliente"
                value={form.client_name}
                onChange={(e) => handleFormChange('client_name', e.target.value)}
              />
              </div>
            </Field>

            <Field label="Nome no WhatsApp">
              <Input
                value={form.whatsapp_name}
                onChange={(e) => handleFormChange('whatsapp_name', e.target.value)}
              />
            </Field>

            <Field label="WhatsApp">
              <Input
                value={form.whatsapp_phone}
                onChange={(e) => handleFormChange('whatsapp_phone', e.target.value)}
              />
            </Field>

            <div className="col-span-2">
              <Field label="Emails convidados">
                <Input
                  value={form.guests_emails}
                  onChange={(e) => handleFormChange('guests_emails', e.target.value)}
                  placeholder="emails separados por vírgula"
                />
              </Field>
            </div>
          </div>
        </Folha>

        <Folha visivel={ve('evento')} title="Data, hora e local">
          <div className="grid grid-cols-2 gap-x-3 gap-y-4">
            <Field label="Tipo de evento">
              <Select
                value={form.event_type}
                onChange={(e) => handleFormChange('event_type', e.target.value)}
              >
                <option value="">Selecione</option>
                {EVENT_TYPES.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </Select>
            </Field>

            <Field label="Data">
              <Input
                type="date"
                value={form.event_date}
                onChange={(e) => handleFormChange('event_date', e.target.value)}
              />
            </Field>

            <Field label="Hora">
              <Input
                type="time"
                step="60"
                value={form.event_time}
                onChange={(e) => handleFormChange('event_time', e.target.value)}
              />
            </Field>

            <Field label="Duração (min)">
              <Input
                value={form.duration_min}
                onChange={(e) => handleFormChange('duration_min', e.target.value)}
              />
            </Field>

            <div className="col-span-2">
              <Field label="Local">
                <Input
                  value={form.location_name}
                  onChange={(e) =>
                    handleFormChange('location_name', e.target.value)
                  }
                />
              </Field>
            </div>
          </div>
        </Folha>

        <Folha visivel={ve('operacao')} title="Formação e som">
          <div className="grid grid-cols-2 gap-x-3 gap-y-4">
            <Field label="Formação">
              <Select
                value={form.formation}
                onChange={(e) =>
                  aplicarAutomaticosDaFormacao(
                    e.target.value,
                    form.reception_hours,
                    form.has_sound
                  )
                }
              >
                <option value="">Selecione</option>
                {FORMATIONS.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </Select>
            </Field>

            <Field label="Instrumentos">
              <Input
                value={form.instruments}
                onChange={(e) => handleFormChange('instruments', e.target.value)}
              />
            </Field>

            <Field label="Receptivo (h)">
              <Input
                value={form.reception_hours}
                onChange={(e) =>
                  aplicarAutomaticosDaFormacao(
                    form.formation,
                    e.target.value,
                    form.has_sound
                  )
                }
              />
            </Field>

            <Field label="Pago até agora">
              <Input
                value={form.paid_amount}
                onChange={(e) => handleFormChange('paid_amount', e.target.value)}
              />
            </Field>

            <Field label="Status">
              <Select
                value={form.status}
                onChange={(e) => handleFormChange('status', e.target.value)}
              >
                {['Rascunho', 'Confirmado', 'Executado'].map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </Select>
            </Field>

            <label className="flex items-center justify-between rounded-[18px] border border-[#e4e7ec] bg-[#f8fafc] px-4 py-4">
              <span className="text-[15px] font-bold text-[#0f172a]">
                Tem som
              </span>
              <input
                type="checkbox"
                checked={!!form.has_sound}
                onChange={(e) =>
                  aplicarAutomaticosDaFormacao(
                    form.formation,
                    form.reception_hours,
                    e.target.checked
                  )
                }
                className="h-5 w-5"
              />
            </label>

            <div className="col-span-2">
              <Field label="Observações">
                <textarea
                  value={form.observations}
                  onChange={(e) =>
                    handleFormChange('observations', e.target.value)
                  }
                  rows={3}
                  className="w-full rounded-[18px] border border-[#e4e7ec] bg-white px-4 py-4 text-[15px] font-semibold text-[#0f172a] outline-none"
                />
              </Field>
            </div>
          </div>
          <TrajeDoEvento key={editandoId || 'novo'} eventId={editandoId} />
        </Folha>

        <Folha visivel={ve('custos')} title="Custos do evento">
          <div className="grid grid-cols-2 gap-4">
            <Field label="Custo músicos">
              <Input
                value={form.musician_cost}
                onChange={(e) => handleFormChange('musician_cost', e.target.value)}
              />
            </Field>

            <Field label="Custo som">
              <Input
                value={form.sound_cost}
                onChange={(e) => handleFormChange('sound_cost', e.target.value)}
              />
            </Field>

            <Field label="Transporte extra">
              <Input
                value={form.extra_transport_cost}
                onChange={(e) =>
                  handleFormChange('extra_transport_cost', e.target.value)
                }
              />
            </Field>

            <Field label="Outros custos">
              <Input
                value={form.other_cost}
                onChange={(e) => handleFormChange('other_cost', e.target.value)}
              />
            </Field>
          </div>
        </Folha>
        {guideEnabled ? null : (
          <footer>
            {indice > 0 ? <button type="button" className="hx-liga" onClick={() => setPasso(PASSOS[indice - 1][0])}>Voltar</button> : <span />}
            {indice < PASSOS.length - 1 ? <button type="button" className="hx-tecla hx-bt" onClick={() => setPasso(PASSOS[indice + 1][0])}>Seguinte: {PASSOS[indice + 1][1]}</button> : null}
          </footer>
        )}
      </section>

      <aside className="space-y-4">
        <div className="hx-visor" role="group" aria-label="Resumo automático">
          <span>Valor acertado</span>
          <strong>{financial.agreedAmountFormatted}</strong>
          <dl>
            {[['Formação', financial.formationPriceFormatted], ['Som', financial.soundPriceFormatted], ['Receptivo', financial.receptionPriceFormatted], ['Em aberto', financial.openAmountFormatted], ['Lucro final', financial.profitAmountFormatted], ['Pagamento', financial.paymentStatus]].map(([rotulo, valor]) => <div key={rotulo}><dt>{rotulo}</dt><dd>{valor}</dd></div>)}
          </dl>
        </div>
        <div className="hx-acoes">
          <button type="button" onClick={salvarEvento} disabled={salvando} className="hx-laca disabled:opacity-60">{salvando ? 'Salvando...' : editandoId ? 'Atualizar evento' : 'Criar evento'}</button>
          {editandoId ? <button type="button" onClick={cancelarEdicao} className="hx-liga">Cancelar</button> : null}
          {ENABLE_CONTRACT_IMPORT_UI && !editandoId ? <button type="button" onClick={() => setImportOpen(true)} className="hx-liga">Importar contrato</button> : null}
        </div>
      </aside>
      {guideEnabled && guideReady ? <EventOnboardingGuideCard /> : null}
      {ENABLE_CONTRACT_IMPORT_UI ? (
        <ExternalContractImportModal
          open={importOpen}
          onClose={() => setImportOpen(false)}
          onImported={(result) => {
            if (result?.reviewedData && !result?.eventId) {
              Object.entries(result.reviewedData).forEach(([key, value]) => handleFormChange(key, value));
            }
            if (result?.eventId) {
              window.location.href = `/eventos/${result.eventId}`;
            }
          }}
          initialData={form}
          toast={toast}
        />
      ) : null}
    </div>
  );
}
