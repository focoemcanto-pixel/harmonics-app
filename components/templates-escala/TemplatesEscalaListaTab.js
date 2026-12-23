'use client';

import { useId } from 'react';

const vagasDe = (template) => String(template.instruments || template.formation || '').split(/[,;+/]| e /).map((x) => x.trim()).filter(Boolean);

const SIGLAS = [[/viol[aã]o/i, 'Vlão'], [/violino/i, 'Vln'], [/voz|vocal/i, 'Voz'], [/teclado|piano/i, 'Tec'], [/sax/i, 'Sax'], [/percuss|bateria/i, 'Perc'], [/cello|violoncelo/i, 'Cel']];
const sigla = (vaga = '') => (SIGLAS.find(([regra]) => regra.test(vaga)) || [])[1] || vaga.slice(0, 3);

/* Planta de palco: cada músico é um foco em semicírculo. */
function Palco({ vagas }) {
  const n = Math.max(1, Math.min(vagas.length, 8));
  return (
    <span className="hx-palco" aria-hidden="true">
      {Array.from({ length: n }).map((_, i) => {
        const a = Math.PI * (n === 1 ? 0.5 : 0.12 + (0.76 * i) / (n - 1));
        const raio = n > 4 && i % 2 ? 0.52 : 1;
        return <i key={i} data-cheio={n > 4 || undefined} style={{ left: `${50 - Math.cos(a) * 38 * (raio < 1 ? 0.72 : 1)}%`, top: `${80 - Math.sin(a) * 52 * raio}%` }}>{sigla(vagas[i])}</i>;
      })}
    </span>
  );
}

export default function TemplatesEscalaListaTab({ templates, busca, setBusca, formationFilter, setFormationFilter, activeFilter, setActiveFilter, formations, iniciarEdicao, excluirTemplate, alternarStatus }) {
  const grupo = useId();
  return (
    <section className="space-y-5">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-[1.4fr_1fr_1fr]">
        <label className="hx-campo col-span-2 md:col-span-1">Buscar<input type="search" value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Nome, formação ou instrumento" autoComplete="off" /></label>
        <label className="hx-campo">Formação<select value={formationFilter} onChange={(e) => setFormationFilter(e.target.value)}><option value="all">Todas</option>{formations.map((formation) => <option key={formation} value={formation}>{formation}</option>)}</select></label>
        <label className="hx-campo">Situação<select value={activeFilter} onChange={(e) => setActiveFilter(e.target.value)}><option value="all">Todas</option><option value="active">Só ativos</option><option value="inactive">Só inativos</option></select></label>
      </div>

      {templates.length === 0 ? <p className="hx-vazio">Nenhum modelo aqui. Crie um ou ajuste a busca.</p> : (
        <ul className="hx-palcos">
          {templates.map((template) => {
            const ativo = template.is_active !== false;
            return (
              <li key={template.id} data-inativo={!ativo || undefined}>
                <details name={grupo}>
                  <summary>
                    <Palco vagas={vagasDe(template)} />
                    <b>{template.name || 'Modelo sem nome'}</b>
                    <small>{template.items_count || 0} {template.items_count === 1 ? 'músico' : 'músicos'}{ativo ? '' : ', inativo'}</small>
                  </summary>
                  <div className="hx-palco-corpo">
                    <dl className="hx-dados">
                      <div><dt>Formação</dt><dd>{template.formation || '-'}</dd></div>
                      <div><dt>Prioridade</dt><dd>{template.suggestion_priority ?? 100}</dd></div>
                      <div><dt>Instrumentos</dt><dd>{template.instruments || '-'}</dd></div>
                      {template.compatible_tags ? <div><dt>Tags compatíveis</dt><dd>{template.compatible_tags}</dd></div> : null}
                    </dl>
                    {template.notes ? <p className="hx-obs">{template.notes}</p> : null}
                    <div className="hx-acoes">
                      <button type="button" className="hx-laca" onClick={() => iniciarEdicao(template)}>Editar</button>
                      <button type="button" className="hx-liga" onClick={() => alternarStatus(template)}>{ativo ? 'Desativar' : 'Ativar'}</button>
                      <button type="button" className="hx-liga perigo" onClick={() => excluirTemplate(template.id)}>Excluir</button>
                    </div>
                  </div>
                </details>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
