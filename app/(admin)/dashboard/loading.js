'use client';

import DashboardClient, { temLeituraDaHoje } from './DashboardClient';
import { AdminContentSkeleton } from '@/components/layout/AppShellSkeleton';

// Volta à Hoje quando o roteador precisa ir ao servidor: mostra a última leitura desta aba (memória,
// mesma identidade) em vez do esqueleto; a página do servidor substitui quando chegar.
export default function CarregandoHoje() {
  return temLeituraDaHoje() ? <DashboardClient inicial={null} /> : <AdminContentSkeleton label="Abrindo página" />;
}
