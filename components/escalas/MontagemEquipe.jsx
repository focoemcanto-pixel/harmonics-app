'use client';

import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Plus, Replace, Search, Trash2 } from 'lucide-react';
import EventServices from '@/components/contracts/EventServices';
import Vagas from '@/components/instrumento/Vagas';
import { nomeFuncao } from '@/lib/escalas/painel.mjs';
import { vagasDaEscala, funcoesNormalizadas } from '@/lib/escalas/coverage-policy.mjs';
import { availabilityText } from '@/lib/contacts/availability-policy.mjs';

const STATUS = { confirmed: ['Confirmado', 'emerald'], pending: ['Aguarda resposta', 'amber'], backup: ['Reserva', 'azul'], declined: ['Recusou', 'red'] };
const statusDe = (valor) => STATUS[String(valor || 'pending').toLowerCase()] || STATUS.pending;
const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;

function Pessoa({ contato, etiqueta, ocupado, verbo, disponibilidade, onEscolher }) {
  const bloqueado = Boolean(contato.availability_block);
  return (
    <li>
      <div className="hx-pessoa">
        <div>
          <b>{contato.name || 'Sem nome'}</b>
          <small>{[etiqueta, contato.phone].filter(Boolean).join(', ') || 'Sem função cadastrada'}</small>
          {disponibilidade ? <small className={bloqueado ? 'aviso' : ''}>{availabilityText(contato.availability_block)}</small> : null}
          {ocupado ? <small className="aviso">Já está em {ocupado.nome || 'outro show'} nesse dia{ocupado.hora ? `, às ${ocupado.hora}` : ''}</small> : null}
        </div>
        <button type="button" className="hx-laca hx-bt disabled:opacity-60" disabled={bloqueado} onClick={() => onEscolher(contato)} aria-label={`${bloqueado ? 'Bloqueado' : verbo}: ${contato.name || 'músico'}`}>
          {bloqueado ? 'Bloqueado' : verbo}
        </button>
      </div>
    </li>
  );
}

export default function MontagemEquipe({ tela, ocupados, onMudanca, funcaoInicial, cabecalho, linksAdmin = true }) {
  const {
    eventId, evento, carregando, erro, sucesso, editando, salvando, enviandoConvites, inviteProgress, setServiceSpecs, serviceSpecs,
    equipe, equipeSalva, equipeLocal, resumo, diferenca, templateSugerido, itensTemplate, outrasSugestoes,
    formatarTemplate, repertorioLabel, abertoLabel, busca, setBusca, contatos, contatosFiltrados, sugeridos, etiquetaDe,
    disponibilidadeAtiva, acoes,
  } = tela;
  const [funcao, setFuncao] = useState('');
  const [troca, setTroca] = useState(null);

  // Mesma regra do indicador de cobertura (agenda, alertas): funções normalizadas, uma exigência por serviço contratado.
  const vagas = useMemo(() => vagasDaEscala({ servicos: serviceSpecs, evento, equipe }), [serviceSpecs, evento, equipe]);
  // Vaga tocada: quem faz aquela função, pela mesma equivalência de nomes (Piano = Pianista = Tecladista…), sem quem já está na equipe.
  const naEquipe = useMemo(() => new Set(equipeLocal.map((i) => String(i.musician_id))), [equipeLocal]);
  const porFuncao = useMemo(() => {
    if (!funcao || funcao === 'músico') return null;
    const alvo = funcoesNormalizadas(funcao)[0] || funcao; // vaga vinda da mesa do Admin pode chegar com o nome cadastrado ("Piano")
    const casa = (x) => x === alvo || (alvo === 'voz' && x.startsWith('voz'));
    return contatos.filter((c) => !naEquipe.has(String(c.id)) && funcoesNormalizadas(etiquetaDe(c)).some(casa)).slice(0, 12);
  }, [funcao, contatos, naEquipe, etiquetaDe]);
  const abertas = vagas.filter((vaga) => vaga.estado === 'vaga');
  const mudou = editando && JSON.stringify(equipeLocal.map((i) => [i.musician_id, i.role, i.status, i.notes])) !== JSON.stringify(equipeSalva.map((i) => [i.musician_id, i.role, i.status, i.notes]));
  useEffect(() => { onMudanca?.(mudou); }, [mudou, onMudanca]);

  const nasVagas = new Set(vagas.map((vaga) => vaga.item?.musician_id).filter(Boolean).map(String));
  const foraDasVagas = equipe.some((item) => !nasVagas.has(String(item.musician_id)));
  const indisponiveis = disponibilidadeAtiva
    ? equipe.filter((item) => contatos.find((c) => String(c.id) === String(item.musician_id))?.availability_block)
    : [];

  function buscarFuncao(nome) {
    if (!editando) acoes.iniciarEdicao();
    setTroca(null);
    setFuncao(funcao === nome && editando ? '' : nome);
    setBusca('');
    window.setTimeout(() => document.getElementById('hx-quem')?.scrollIntoView({ block: 'start', behavior: 'smooth' }), 60);
  }

  // Veio de uma vaga tocada na mesa: já abre procurando quem faz aquela função.
  const pediu = useRef(false);
  useEffect(() => {
    if (carregando || erro || pediu.current || !funcaoInicial) return;
    pediu.current = true;
    window.setTimeout(() => buscarFuncao(funcaoInicial), 0);
  });

  function pedirTroca(index) {
    const item = equipeLocal[index];
    setTroca({ index, id: item.musician_id, nome: item.musician_name, papel: item.role });
    setFuncao('');
    setBusca(item.role || item.contact_tag_text || '');
    document.getElementById('hx-quem')?.scrollIntoView({ block: 'start', behavior: 'smooth' });
  }

  function escolher(contato) {
    if (troca) {
      const index = equipeLocal.findIndex((item) => String(item.musician_id) === String(troca.id));
      if (index >= 0) acoes.removerMusico(index);
      acoes.adicionarMusico(contato);
      if (troca.papel) acoes.atualizarItem(index >= 0 ? equipeLocal.length - 1 : equipeLocal.length, 'role', troca.papel);
    } else {
      acoes.adicionarMusico(contato);
      if (funcao && funcao !== 'músico') acoes.atualizarItem(equipeLocal.length, 'role', nomeFuncao(funcao));
    }
    setTroca(null);
    setFuncao('');
  }

  function cancelar() {
    setTroca(null);
    setFuncao('');
    acoes.cancelarEdicao();
  }

  if (carregando) return <div className="space-y-3" role="status" aria-label="Carregando equipe"><div className="hx-skeleton h-24 rounded-[10px]" /><div className="hx-skeleton h-56 rounded-[10px]" /></div>;
  if (erro) return <div className="hx-aviso erro" role="alert">{erro}</div>;

  const lista = porFuncao && !troca && !busca.trim() ? porFuncao : busca.trim() ? contatosFiltrados : sugeridos;
  const frase = resumo.total === 0
    ? 'Ninguém escalado ainda.'
    : `${plural(resumo.confirmados, 'confirmado', 'confirmados')} de ${plural(resumo.total, 'músico', 'músicos')}${resumo.pendentes ? `, ${resumo.pendentes} sem resposta` : ''}${resumo.recusados ? `, ${plural(resumo.recusados, 'recusa', 'recusas')}` : ''}.`;

  const quadro = (
    <section aria-label="Funções do show" className="hx-folha pb-5">
      {cabecalho ? <h3 className="text-[22px]">{evento?.client_name || 'Evento'}</h3> : null}
      <p className="mb-3 mt-1 text-[16px]">{frase}{abertas.length ? ` ${abertas.length === 1 ? 'Falta 1 função' : `Faltam ${abertas.length} funções`}.` : ''}</p>
      <Vagas vagas={vagas} onEscolher={buscarFuncao} ativa={funcao} />
      {indisponiveis.length ? <p role="alert" className="mt-3 text-[15px] font-semibold text-red-700">{indisponiveis.map((item) => item.musician_name || 'Músico').join(', ')} avisou que não pode nesta data. A escala foi mantida.</p> : null}
    </section>
  );

  if (!editando) {
    return (
      <div className="space-y-5">
        {sucesso ? <div className="hx-aviso" role="status">{sucesso}</div> : null}
        {quadro}
        <div className="hx-acoes">
          <button type="button" className="hx-tecla" onClick={acoes.iniciarEdicao}><Plus size={20} aria-hidden="true" />{equipe.length ? 'Ajustar equipe' : 'Montar equipe'}</button>
          {equipeSalva.length === 0 && templateSugerido && itensTemplate.length > 0 ? (
            <button type="button" className="hx-laca" onClick={acoes.aplicarTemplateSugerido}>Usar {formatarTemplate(templateSugerido)}</button>
          ) : null}
        </div>
        {equipeSalva.length === 0 && outrasSugestoes.length > 0 ? <p className="text-[15px] text-slate-500">Outros modelos parecidos: {outrasSugestoes.map(formatarTemplate).join('; ')}.</p> : null}
        {equipe.length ? (
          <details className="hx-indice" open={foraDasVagas || undefined}>
            <summary>Respostas e contatos</summary>
            <ul className="hx-lista-pessoas">
            {equipe.map((item) => {
              const [rotulo, tom] = statusDe(item.status);
              return (
                <li key={`${item.musician_id}-${item.role}`}>
                  <div className="hx-pessoa">
                    <div>
                      <b>{item.musician_name || 'Músico sem nome'}</b>
                      <small>{[item.role || item.contact_tag_text || 'Função não definida', item.musician_phone].filter(Boolean).join(', ')}</small>
                      {item.notes ? <small>{item.notes}</small> : null}
                    </div>
                    <span className="hx-sit text-[15px] font-semibold" data-tom={tom}>{rotulo}</span>
                  </div>
                </li>
              );
            })}
            </ul>
          </details>
        ) : null}
        <p className="flex flex-wrap gap-x-5 text-[15px] text-slate-500">
          {abertoLabel ? <span className="inline-flex items-center gap-1">{Number(evento?.open_amount || 0) > 0 ? `Falta receber ${abertoLabel}.` : 'Tudo recebido.'}<Link className="hx-liga" href="/pagamentos">Pagamentos</Link></span> : null}
          <span className="inline-flex items-center gap-1">Repertório: {repertorioLabel}.{linksAdmin ? <Link className="hx-liga" href="/repertorios">Repertórios</Link> : null}</span>
        </p>
        <details className="hx-indice"><summary>Serviços contratados</summary><EventServices eventId={eventId} onLoad={setServiceSpecs} /></details>
      </div>
    );
  }

  return (
    <div>
      {quadro}
      <div className="hx-duas mt-7">
        <section aria-labelledby="hx-quem">
          <h3 id="hx-quem" className="hx-titulo mb-3 scroll-mt-4 text-[26px]">{troca ? `Quem entra no lugar de ${troca.nome}?` : funcao && funcao !== 'músico' ? `Quem faz ${nomeFuncao(funcao).toLowerCase()}?` : 'Quem pode tocar'}</h3>
          <div className="hx-folha">
            <label className="hx-campo"><span className="inline-flex items-center gap-1.5"><Search size={15} aria-hidden="true" />Nome, função, WhatsApp ou e-mail</span>
              <input type="search" value={busca} onChange={(e) => { setBusca(e.target.value); setFuncao(''); }} autoComplete="off" />
            </label>
            <div className="hx-acoes mt-1">
              {troca ? <button type="button" className="hx-liga" onClick={() => { setTroca(null); setBusca(''); }}>Desistir da troca</button> : null}
              {!troca && busca ? <button type="button" className="hx-liga" onClick={() => { setBusca(''); setFuncao(''); }}>Ver sugestões</button> : null}
            </div>
            <ul className="hx-lista-pessoas">
              {lista.length ? lista.map((contato) => (
                <Pessoa key={contato.id} contato={contato} etiqueta={etiquetaDe(contato)} ocupado={ocupados?.get(String(contato.id))} verbo={troca ? 'Trocar' : 'Escalar'} disponibilidade={disponibilidadeAtiva} onEscolher={escolher} />
              )) : <li className="hx-vazio">Nenhum músico encontrado. Tente outro nome ou função.</li>}
            </ul>
          </div>
        </section>
        <section aria-labelledby="hx-escalados" className="mt-8 min-[900px]:mt-0">
          <h3 id="hx-escalados" className="hx-titulo hx-titulo-2 mb-3">Equipe deste show</h3>
          <ul className="hx-folha">
            {equipeLocal.length ? equipeLocal.map((item, index) => {
              const semFuncao = !String(item.role || '').trim();
              const choque = ocupados?.get(String(item.musician_id));
              return (
                <li key={`${item.musician_id}-${index}`} className="hx-equipe-item">
                  <details open={semFuncao || undefined}>
                    <summary>
                      <b>{item.musician_name || 'Músico sem nome'}</b>
                      <span className="hx-sit" data-tom={statusDe(item.status)[1]}>{statusDe(item.status)[0]}</span>
                      <small>{item.role || 'Sem função'}</small>
                    </summary>
                  {choque ? <p className="text-[14px] font-semibold text-red-700">Já está em {choque.nome || 'outro show'} nesse dia{choque.hora ? `, às ${choque.hora}` : ''}.</p> : null}
                  <div className="campos">
                    <label className="hx-campo">Função
                      <input type="text" value={item.role} aria-invalid={semFuncao} placeholder="Ex.: Violão" onChange={(e) => acoes.atualizarItem(index, 'role', e.target.value)} />
                    </label>
                    <label className="hx-campo">Resposta
                      <select value={item.status} onChange={(e) => acoes.atualizarItem(index, 'status', e.target.value)}>
                        <option value="pending">Aguarda</option><option value="confirmed">Confirmado</option><option value="declined">Recusou</option><option value="backup">Reserva</option>
                      </select>
                    </label>
                  </div>
                  {semFuncao ? <p className="mt-1 text-[14px] font-semibold text-red-700">Escreva a função deste músico.</p> : null}
                  <details className="mt-1" open={Boolean(item.notes) || undefined}>
                    <summary className="hx-liga cursor-pointer list-none">Observações</summary>
                    <label className="hx-campo"><span className="sr-only">Observações para {item.musician_name}</span>
                      <textarea rows={2} value={item.notes} placeholder="Ex.: chega 1h antes" onChange={(e) => acoes.atualizarItem(index, 'notes', e.target.value)} />
                    </label>
                  </details>
                  <div className="hx-acoes">
                    <button type="button" className="hx-liga" onClick={() => pedirTroca(index)}><Replace size={16} aria-hidden="true" />Substituir</button>
                    <button type="button" className="hx-liga perigo" onClick={() => acoes.removerMusico(index)} aria-label={`Remover ${item.musician_name || 'músico'}`}><Trash2 size={16} aria-hidden="true" />Remover</button>
                  </div>
                  </details>
                </li>
              );
            }) : <li className="hx-vazio">Escolha músicos na lista para montar a equipe.</li>}
          </ul>
        </section>
      </div>
      <div className="hx-rodape">
        <p role="status">
          {plural(diferenca.total, 'músico', 'músicos')}
          {diferenca.novos ? `, ${plural(diferenca.novos, 'novo convite', 'novos convites')}` : ''}
          {diferenca.removidos ? `, ${plural(diferenca.removidos, 'saída', 'saídas')}` : ''}
          {diferenca.funcoesVazias ? `, ${plural(diferenca.funcoesVazias, 'função vazia', 'funções vazias')}` : ''}.
        </p>
        <div className="hx-acoes">
          <button type="button" className="hx-tecla disabled:opacity-60" disabled={salvando || enviandoConvites} aria-busy={enviandoConvites || undefined} onClick={acoes.salvarEEnviarConvites}>
            {enviandoConvites ? `Enviando convites (${inviteProgress.current}/${inviteProgress.total})` : 'Salvar e enviar convites'}
          </button>
          <button type="button" className="hx-laca disabled:opacity-60" disabled={salvando || enviandoConvites} aria-busy={(salvando && !enviandoConvites) || undefined} onClick={acoes.salvarEscala}>{salvando && !enviandoConvites ? 'Salvando…' : 'Só salvar'}</button>
          <button type="button" className="hx-bt text-[#d9d0ec] underline underline-offset-4" disabled={salvando || enviandoConvites} onClick={cancelar}>Cancelar</button>
        </div>
      </div>
    </div>
  );
}
