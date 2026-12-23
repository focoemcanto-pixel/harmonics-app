'use client';

import AdminSectionTitle from '../admin/AdminSectionTitle';
import { Field, Input } from '../admin/AdminFormPrimitives';

export default function EventosPricingTab({
  pricing,
  setPricing,
  salvarCustosPadrao,
  salvando,
}) {
  return (
    <section className="rounded-[24px] border border-[#e4e7ec] bg-white p-5 shadow-[0_1px_2px_rgba(16,24,40,0.04)] md:p-6">
      <AdminSectionTitle
        title="Preços automáticos (tabela antiga)"
        subtitle="Somente leitura. Os preços oficiais, com vigência por data do evento, são editados na Central."
      />

      <div className="mb-4 rounded-2xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
        Esta tabela não é mais editável. Ela só completa itens sem regra oficial (ex.: Solo e Septeto). Para alterar preços,
        use <a className="font-bold underline" href="/inbox/inteligencia?tab=tables">Central → Tabelas</a> (somente o Owner).
      </div>

      <table className="hx-tabua">
        <thead><tr><th scope="col">Formação</th><th scope="col">Preço</th><th scope="col">1h</th><th scope="col">2h</th><th scope="col">3h</th></tr></thead>
        <tbody>
          {['Solo', 'Duo', 'Trio', 'Quarteto', 'Quinteto', 'Sexteto', 'Septeto'].map((nome) => {
            const chave = nome.toLowerCase();
            return <tr key={nome}><th scope="row">{nome}</th>{[`price_${chave}`, ...[1, 2, 3].map((h) => `reception_${chave}_${h}h`)].map((campo) => <td key={campo}>{pricing[campo] ?? '-'}</td>)}</tr>;
          })}
          <tr><th scope="row">Som</th><td>{pricing.sound_price ?? '-'}</td><td colSpan={3} /></tr>
        </tbody>
      </table>
      <p className="mt-2 text-[15px] text-slate-500">1h, 2h e 3h são os valores do receptivo.</p>

      {/* Custos padrão do financeiro: continuam editáveis (não fazem parte da tabela de preços). */}
      <div className="mt-5 grid grid-cols-1 gap-5">
        <div>
          <p className="mb-3 text-sm font-semibold text-slate-700">
            Custos padrão
          </p>

          <div className="grid grid-cols-2 gap-3 xl:grid-cols-5">
            <Field label="Custo por músico">
              <Input
                value={pricing.musician_unit_cost ?? ''}
                onChange={(e) =>
                  setPricing({ ...pricing, musician_unit_cost: e.target.value })
                }
              />
            </Field>

            <Field label="Custo padrão som">
              <Input
                value={pricing.sound_default_cost ?? ''}
                onChange={(e) =>
                  setPricing({ ...pricing, sound_default_cost: e.target.value })
                }
              />
            </Field>

            <Field label="Custo padrão transporte">
              <Input
                value={pricing.transport_default_cost ?? ''}
                onChange={(e) =>
                  setPricing({ ...pricing, transport_default_cost: e.target.value })
                }
              />
            </Field>

            <Field label="Outros custos padrão">
              <Input
                value={pricing.other_default_cost ?? ''}
                onChange={(e) =>
                  setPricing({ ...pricing, other_default_cost: e.target.value })
                }
              />
            </Field>

            <Field label="Observações">
              <Input
                value={pricing.finance_notes ?? ''}
                onChange={(e) =>
                  setPricing({ ...pricing, finance_notes: e.target.value })
                }
              />
            </Field>
          </div>
        </div>

        <div>
          <button
            type="button"
            onClick={salvarCustosPadrao}
            disabled={salvando}
            className="rounded-[18px] bg-violet-600 px-5 py-4 text-[14px] font-black text-white shadow-[0_12px_28px_rgba(124,58,237,0.18)] disabled:opacity-60"
          >
            {salvando ? 'Salvando...' : 'Salvar custos padrão'}
          </button>
        </div>
      </div>
    </section>
  );
}