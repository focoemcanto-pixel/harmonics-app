'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useConfirm } from '@/hooks/useConfirm';
import { useAppToast } from '@/components/ui/ToastProvider';
import { TIPOS, corpoDaPaleta, formDaPaleta, fotosCaem, resumoPaleta, sugestoesLivres } from '@/lib/outfits/outfit-view.mjs';
import Arara, { Tecido } from './Arara';
import FotoTraje from './FotoTraje';
import { pedir, prepararFoto } from './api';

const FEITO = { gerar: 'Pedido na fila. A foto volta aqui para você aprovar.', enviar: 'Foto recebida. Falta aprovar.', approve: 'Aprovada. Os membros já podem ver.', reject: 'Foto recusada.', cancel: 'Pedido cancelado.', retirar: 'Foto fora do ar.' };

function Formulario({ form, setForm, sugestoes, original, salvando, erro, aoSalvar, aoCancelar }) {
  const cor = (i, campo, v) => setForm((f) => ({ ...f, colors: f.colors.map((c, j) => (j === i ? { ...c, [campo]: v } : c)) }));
  return (
    <form className="hx-tr-form" onSubmit={(e) => { e.preventDefault(); aoSalvar(); }}>
      {!original && sugestoes.length ? (
        <div className="hx-tr-sugestoes" role="group" aria-label="Começar por uma sugestão">
          {sugestoes.map((s) => <button key={s.name} type="button" className="hx-tr-sugestao" onClick={() => setForm(formDaPaleta(s))}><Tecido colors={s.colors} />{s.name}</button>)}
        </div>
      ) : null}
      <div className="hx-tr-lado">
      <label className="hx-campo">Nome da combinação<input value={form.name} maxLength={60} required onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} /></label>
      <fieldset className="hx-tr-cores">
        <legend>Cores, de cima para baixo</legend>
        {form.colors.map((c, i) => (
          <div key={i} className="hx-tr-cor">
            <input type="color" value={/^#[0-9a-f]{6}$/i.test(c.hex) ? c.hex : '#f6f4ef'} aria-label={`Tom da cor ${i + 1}`} onChange={(e) => cor(i, 'hex', e.target.value)} />
            <input value={c.name} maxLength={40} required placeholder="Ex.: Bege" aria-label={`Nome da cor ${i + 1}`} onChange={(e) => cor(i, 'name', e.target.value)} />
            {form.colors.length > 1 ? <button type="button" className="hx-liga perigo" aria-label={`Tirar a cor ${c.name || i + 1}`} onClick={() => setForm((f) => ({ ...f, colors: f.colors.filter((_, j) => j !== i) }))}>Tirar</button> : null}
          </div>
        ))}
        {form.colors.length < 5 ? <button type="button" className="hx-liga" onClick={() => setForm((f) => ({ ...f, colors: [...f.colors, { name: '', hex: '#D9C4A3' }] }))}>Mais uma cor</button> : null}
      </fieldset>
      </div>
      <div className="hx-tr-lado">
      <label className="hx-campo">Peças masculinas, uma por linha<textarea rows={4} value={form.mens} onChange={(e) => setForm((f) => ({ ...f, mens: e.target.value }))} /></label>
      <label className="hx-campo">Orientação feminina<textarea rows={2} maxLength={300} value={form.womens_note} onChange={(e) => setForm((f) => ({ ...f, womens_note: e.target.value }))} /></label>
      </div>
      {fotosCaem(original, corpoDaPaleta(form)) ? <p className="hx-aviso" role="status">Ao salvar, as fotos atuais saem do ar: elas mostram as cores ou peças antigas.</p> : null}
      {erro ? <p className="hx-aviso erro" role="alert">{erro}</p> : null}
      <div className="hx-acoes">
        <button type="submit" className="hx-laca" disabled={salvando}>{salvando ? 'Salvando…' : 'Salvar combinação'}</button>
        <button type="button" className="hx-liga" onClick={aoCancelar}>Cancelar</button>
      </div>
    </form>
  );
}

export default function TrajesClient() {
  const [dados, setDados] = useState(null); const [erro, setErro] = useState('');
  const [valor, setValor] = useState(null); const [form, setForm] = useState(null); const [erroForm, setErroForm] = useState('');
  const [ocupado, setOcupado] = useState(''); const vivo = useRef(true); const folha = useRef(null);
  const { confirm } = useConfirm() || {}; const toast = useAppToast();

  const carregar = useCallback(async () => {
    try { const d = await pedir('/api/outfits/palettes'); if (vivo.current) { setDados(d); setErro(''); } return d; }
    catch (e) { if (vivo.current) setErro(e.message); return null; }
  }, []);
  useEffect(() => {
    vivo.current = true; carregar();
    // As fotos chegam do gerador fora desta tela: ao voltar para ela, relê sem apagar nada.
    const volta = () => { if (document.visibilityState === 'visible') carregar(); };
    document.addEventListener('visibilitychange', volta);
    return () => { vivo.current = false; document.removeEventListener('visibilitychange', volta); };
  }, [carregar]);

  const palettes = dados?.palettes || []; const nova = form && !form.id;
  const atual = nova ? null : palettes.find((p) => p.id === valor) || palettes[0] || null;
  const sugestoes = sugestoesLivres(dados?.presets, palettes);
  const espera = palettes.filter((p) => resumoPaleta(p).tom === 'espera').length;
  // Na edição, o tecido da arara mostra o que está sendo escolhido agora.
  const itens = palettes.map((p) => (form?.id === p.id ? { ...p, name: form.f.name, colors: form.f.colors } : { ...p, resumo: resumoPaleta(p) }));
  const setF = (fn) => setForm((x) => (x ? { ...x, f: typeof fn === 'function' ? fn(x.f) : fn } : x));

  async function largar() {
    if (!form || JSON.stringify(form.f) === form.inicio) return true;
    return confirm ? confirm({ title: 'Descartar o que você mudou?', description: 'A combinação volta a ficar como estava.', confirmText: 'Descartar', cancelText: 'Continuar editando' }) : true;
  }
  const abrir = (p) => { const f = formDaPaleta(p); setErroForm(''); setForm({ id: p?.id || null, f, inicio: JSON.stringify(f) }); folha.current?.focus({ preventScroll: true }); };
  async function escolher(id) { if (id === form?.id || !(await largar())) return; setForm(null); setValor(id); }

  async function salvar() {
    setOcupado('form'); setErroForm('');
    try {
      const d = await pedir(form.id ? `/api/outfits/palettes/${form.id}` : '/api/outfits/palettes', form.id ? 'PATCH' : 'POST', corpoDaPaleta(form.f));
      await carregar(); setValor(d.palette?.id || form.id); setForm(null); toast.success('Combinação salva.');
    } catch (e) { setErroForm(e.message); } finally { setOcupado(''); }
  }
  async function usarSugestoes() {
    setOcupado('sugestoes'); let n = 0;
    try { for (const s of sugestoes) { await pedir('/api/outfits/palettes', 'POST', s); n++; } toast.success(`${n} combinações na arara.`); }
    catch (e) { toast.error(n ? `${n} entraram. ${e.message}` : e.message); }
    await carregar(); setOcupado('');
  }
  async function arquivar() {
    if (confirm && !(await confirm({ title: `Tirar ${atual.name} da arara?`, description: 'Ela some daqui. Os eventos que já usam essa combinação continuam com ela.', confirmText: 'Tirar da arara', cancelText: 'Manter', variant: 'danger' }))) return;
    setOcupado('form'); try { await pedir(`/api/outfits/palettes/${atual.id}`, 'DELETE'); setValor(null); await carregar(); toast.success('Fora da arara.'); } catch (e) { toast.error(e.message); } setOcupado('');
  }
  async function agir(acao, kind, ref, arquivo) {
    if (acao === 'retirar' && confirm && !(await confirm({ title: 'Tirar esta foto do ar?', description: 'Os membros deixam de ver a foto. As cores e as peças continuam aparecendo.', confirmText: 'Tirar do ar', cancelText: 'Manter', variant: 'danger' }))) return;
    setOcupado(kind);
    try {
      const novo = () => pedir('/api/outfits/references', 'POST', { palette_id: atual.id, kind });
      if (acao === 'gerar') await novo();
      else if (acao === 'enviar') { const foto = await prepararFoto(arquivo); await pedir(`/api/outfits/references/${(ref || (await novo()).reference).id}`, 'PUT', foto); }
      else await pedir(`/api/outfits/references/${ref.id}`, 'PATCH', { action: acao === 'retirar' ? 'reject' : acao });
      toast.success(FEITO[acao]);
    } catch (e) { toast.error(e.message); }
    await carregar(); setOcupado('');
  }

  if (!dados) return erro
    ? <div className="hx-aviso erro" role="alert"><p>{erro}</p><button type="button" className="hx-tecla hx-bt mt-3" onClick={carregar}>Tentar de novo</button></div>
    : <div aria-busy="true"><Arara rotulo="Carregando combinações" itens={[]} vazia /><p className="sr-only" role="status">Carregando combinações</p></div>;

  return (
    <div className="hx-tr">
      <p className="hx-tr-guia" role="status">{espera ? `${espera} ${espera === 1 ? 'combinação espera' : 'combinações esperam'} a sua aprovação.` : palettes.length ? 'As cores e peças aparecem para o músico no evento. Foto, só depois de aprovada.' : 'A arara está vazia.'}</p>
      {erro ? <p className="hx-aviso erro" role="alert">{erro} O que você vê pode estar desatualizado.</p> : null}
      <Arara rotulo="Combinações de traje" valor={nova ? 'nova' : atual?.id} vazia={!palettes.length && !nova} aoEscolher={escolher}
        itens={nova ? [...itens, { id: 'nova', name: form.f.name || 'Nova', colors: form.f.colors }] : itens}
        extra={nova ? null : <button type="button" className="hx-tr-cabide hx-tr-mais" onClick={async () => { if (await largar()) abrir(null); }}><span className="hx-tr-tecido" data-falta="" aria-hidden="true"><i>+</i></span><b>Nova combinação</b></button>} />
      {!palettes.length && !nova && sugestoes.length ? <div className="hx-acoes"><button type="button" className="hx-laca" disabled={Boolean(ocupado)} onClick={usarSugestoes}>{ocupado === 'sugestoes' ? 'Pendurando…' : `Usar as ${sugestoes.length} combinações sugeridas`}</button></div> : null}
      {form || atual ? (
        <section className="hx-folha hx-tr-folha" ref={folha} tabIndex={-1} aria-label={form ? (form.id ? 'Editar combinação' : 'Nova combinação') : atual.name}>
          {form ? <>
            <h2>{form.id ? 'Editar combinação' : 'Nova combinação'}</h2>
            <Formulario form={form.f} setForm={setF} sugestoes={sugestoes} original={form.id ? palettes.find((p) => p.id === form.id) : null} salvando={ocupado === 'form'} erro={erroForm} aoSalvar={salvar} aoCancelar={async () => { if (await largar()) setForm(null); }} />
          </> : <>
            <div className="hx-tr-fotos">{TIPOS.map(([k, nome]) => <FotoTraje key={k} palette={atual} kind={k} nome={nome} ocupado={ocupado === k} aoAgir={agir} />)}</div>
            <div className="hx-tr-ficha">
              <h2>{atual.name}</h2>
              <ul className="hx-tr-amostras" aria-label="Cores">{atual.colors.map((c) => <li key={c.hex}><i style={{ background: c.hex }} aria-hidden="true" />{c.name}</li>)}</ul>
              {atual.mens_items?.length ? <><h3>Masculino</h3><ul className="hx-tr-pecas">{atual.mens_items.map((m, i) => <li key={i}>{m}</li>)}</ul></> : null}
              {atual.womens_note ? <><h3>Feminino</h3><p>{atual.womens_note}</p></> : null}
              <div className="hx-acoes hx-tr-fim"><button type="button" className="hx-tecla" onClick={() => abrir(atual)}>Editar</button><button type="button" className="hx-liga perigo" disabled={ocupado === 'form'} onClick={arquivar}>Tirar da arara</button></div>
            </div>
          </>}
        </section>
      ) : null}
    </div>
  );
}
