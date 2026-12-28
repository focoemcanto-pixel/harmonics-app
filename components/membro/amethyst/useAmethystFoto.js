'use client';

// Foto de perfil no Portal do Membro 2.0 (pedido 5 da revisão de 26/12): mesma rota e mesmas regras do Perfil atual
// (/api/membro/avatar: só o titular de um contato ativo; gravação exige o token da sessão, nunca cookie). O recorte usa o
// mesmo AvatarCropEditor e a mesma conversão (prepareContactAvatar). A interface fica no portal (amethyst-reforma.js).
import { useCallback, useEffect, useRef, useState } from 'react';
import { prepareContactAvatar, validateAvatarFile } from '@/lib/contacts/avatar-image.mjs';

const erroDe = async (r) => Error((await r.json().catch(() => ({}))).error || 'Não foi possível atualizar a foto.');

export function useAmethystFoto({ workspaceId, getSession, ativo = true }) {
  const [estado, setEstado] = useState({ src: '', elegivel: false, ocupado: false, msg: '', lida: false });
  const [arquivo, setArquivo] = useState(null);
  const urlRef = useRef(''); const geracao = useRef(0);
  const troca = (blob) => { if (urlRef.current) URL.revokeObjectURL(urlRef.current); urlRef.current = blob ? URL.createObjectURL(blob) : ''; return urlRef.current; };
  const pede = useCallback(async (opcoes = {}) => {
    const s = await getSession?.(); if (!s?.access_token) throw Error('Sua sessão expirou. Entre novamente.');
    return fetch('/api/membro/avatar?workspace=' + encodeURIComponent(workspaceId), { ...opcoes, cache: 'no-store', headers: { Authorization: 'Bearer ' + s.access_token, ...opcoes.headers } });
  }, [workspaceId, getSession]);

  useEffect(() => {
    if (!ativo || !workspaceId) return undefined;
    const g = ++geracao.current; const vale = () => g === geracao.current;
    (async () => {
      try {
        const r = await pede();
        if (!vale()) return;
        if (r.ok) { const b = await r.blob(); if (vale()) setEstado({ src: troca(b), elegivel: true, ocupado: false, msg: '', lida: true }); }
        else if (r.status === 404) setEstado({ src: troca(null), elegivel: true, ocupado: false, msg: '', lida: true });
        else if (r.status === 403) setEstado({ src: troca(null), elegivel: false, ocupado: false, msg: 'Foto disponível apenas para o titular de um contato ativo.', lida: true });
        else throw await erroDe(r);
      } catch (e) { if (vale()) setEstado((x) => ({ ...x, ocupado: false, lida: true, msg: navigator.onLine === false ? '' : e.message || 'Foto indisponível.' })); }
    })();
    return () => { geracao.current++; };
  }, [ativo, workspaceId, pede]);
  useEffect(() => () => troca(null), []);

  const escolhe = useCallback((file) => {
    try { validateAvatarFile(file); setEstado((x) => ({ ...x, msg: '' })); setArquivo(file); }
    catch (e) { setEstado((x) => ({ ...x, msg: e.message || 'Arquivo de imagem inválido.' })); }
  }, []);
  const confirma = useCallback(async (crop) => {
    if (!arquivo) return; const g = geracao.current;
    setEstado((x) => ({ ...x, ocupado: true, msg: '' }));
    try {
      const jpeg = await prepareContactAvatar(arquivo, crop);
      const r = await pede({ method: 'PUT', body: jpeg, headers: { 'Content-Type': 'image/jpeg' } }); if (!r.ok) throw await erroDe(r);
      const v = await pede(); if (!v.ok) throw await erroDe(v);
      const b = await v.blob(); if (g !== geracao.current) return;
      setArquivo(null); setEstado({ src: troca(b), elegivel: true, ocupado: false, msg: 'Foto atualizada no seu cadastro.', lida: true });
    } catch (e) { setEstado((x) => ({ ...x, ocupado: false, msg: e.message || 'Não foi possível atualizar a foto.' })); }
  }, [arquivo, pede]);
  const remove = useCallback(async () => {
    setEstado((x) => ({ ...x, ocupado: true, msg: '' }));
    try { const r = await pede({ method: 'DELETE' }); if (!r.ok) throw await erroDe(r); setEstado({ src: troca(null), elegivel: true, ocupado: false, msg: 'Foto removida.', lida: true }); }
    catch (e) { setEstado((x) => ({ ...x, ocupado: false, msg: e.message || 'Não foi possível remover a foto.' })); }
  }, [pede]);
  return { estado, arquivo, escolhe, confirma, remove, cancela: () => setArquivo(null) };
}
