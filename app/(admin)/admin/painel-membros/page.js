'use client';

import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import ProtectedRoute from '@/components/ProtectedRoute';
import Link from 'next/link';

const MEMBER_PROFILES_SELECT_FIELDS = 'id, name, email, role';
const ESCALAS_RECENTES_SELECT_FIELDS = `
  id,
  created_at,
  status,
  confirmada,
  confirmed,
  evento:eventos(nome, data),
  membro:profiles(name, email)
`;
const ESCALAS_RECENTES_FALLBACK_SELECT_FIELDS = 'id, created_at, status, confirmada, confirmed';

function PainelMembrosContent() {
  const [membros, setMembros] = useState([]);
  const [escalas, setEscalas] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    loadData();
  }, []);

  async function loadData() {
    setLoading(true);
    setError('');

    try {
      const { data: membrosData, error: membrosError } = await supabase
        .from('profiles')
        .select(MEMBER_PROFILES_SELECT_FIELDS)
        .eq('role', 'member')
        .order('name');

      if (membrosError) {
        throw new Error(`Erro ao buscar membros: ${membrosError.message}`);
      }

      const { data: escalasData, error: escalasError } = await supabase
        .from('escalas')
        .select(ESCALAS_RECENTES_SELECT_FIELDS)
        .order('created_at', { ascending: false })
        .limit(10);

      if (escalasError) {
        console.error('Erro ao buscar escalas com JOIN:', escalasError);
        const { data: escalasSimples } = await supabase
          .from('escalas')
          .select(ESCALAS_RECENTES_FALLBACK_SELECT_FIELDS)
          .order('created_at', { ascending: false })
          .limit(10);

        setEscalas(escalasSimples || []);
      } else {
        setEscalas(escalasData || []);
      }

      setMembros(membrosData || []);
    } catch (err) {
      console.error('Erro ao carregar dados:', err);
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  function isConfirmed(escala) {
    return escala.confirmada === true || escala.confirmed === true || escala.status === 'confirmed';
  }

  if (loading) return <p className="text-[17px] text-slate-500">Carregando painel...</p>;
  if (error) return <div role="alert" className="hx-aviso erro">Não foi possível carregar o painel: {error} <button type="button" className="hx-liga" onClick={loadData}>Tentar novamente</button></div>;

  const confirmadas = escalas.filter(isConfirmed).length;
  return (
    <div className="grid gap-6 lg:grid-cols-2 lg:gap-12">
      <header className="lg:col-span-2">
        <h1 className="hx-titulo">Painel de membros</h1>
        <p className="mt-1 text-[17px] leading-snug text-slate-500">{membros.length} {membros.length === 1 ? 'membro' : 'membros'}. {confirmadas} das {escalas.length} escalas recentes estão confirmadas.</p>
      </header>
      <section>
        <div className="flex items-center justify-between"><h2 className="text-[21px] font-semibold text-slate-900">Membros</h2><Link href="/contatos" className="hx-liga">Ver todos</Link></div>
        {membros.length === 0 ? <p className="hx-vazio">Nenhum membro cadastrado.</p> : <ul className="hx-alertas">{membros.slice(0, 5).map((membro) => <li key={membro.id}><span>{membro.name || 'Sem nome'}<small>{membro.email}</small></span></li>)}</ul>}
      </section>
      <section>
        <h2 className="text-[21px] font-semibold text-slate-900">Escalas recentes</h2>
        {escalas.length === 0 ? <p className="hx-vazio">Nenhuma escala recente.</p> : (
          <ul className="hx-alertas">{escalas.slice(0, 5).map((escala) => (
            <li key={escala.id} data-tom={isConfirmed(escala) ? 'ok' : 'attention'}><i aria-hidden="true" /><span>{escala.evento?.nome || 'Evento sem nome'}<small>{[escala.membro?.name || 'Membro', escala.evento?.data ? new Date(escala.evento.data).toLocaleDateString('pt-BR') : 'Sem data', isConfirmed(escala) ? 'confirmada' : 'a confirmar'].join(', ')}</small></span></li>
          ))}</ul>
        )}
      </section>
    </div>
  );
}

export default function PainelMembrosPage() {
  return (
    <ProtectedRoute requiredRole="admin">
      <PainelMembrosContent />
    </ProtectedRoute>
  );
}
