'use client';

import DashboardClient, { DashboardLoading, temLeituraDaHoje } from './DashboardClient';

// Volta à Hoje quando o roteador precisa ir ao servidor: mostra a última leitura desta aba (memória,
// mesma identidade). Sem leitura (abertura fria pelo ícone), mostra o palco do Instrumento (fundo, dial e tecla
// no lugar) em vez de um esqueleto genérico claro: é o que o servidor envia primeiro, antes de a leitura chegar.
export default function CarregandoHoje() {
  return temLeituraDaHoje() ? <DashboardClient inicial={null} /> : <DashboardLoading />;
}
