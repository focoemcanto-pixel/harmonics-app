import DashboardClient from './DashboardClient';
import { carregarDashboardDoUsuario } from '@/lib/dashboard/carregar-dashboard-servidor';

// Rota privada e dinâmica: nunca entra em cache compartilhado.
export const dynamic = 'force-dynamic';

export default async function DashboardPage() {
  const inicial = await carregarDashboardDoUsuario();
  return <DashboardClient inicial={inicial} />;
}
