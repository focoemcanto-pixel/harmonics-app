import DashboardClient from './DashboardClient';
import { carregarDashboardServidor, usuarioDoServidor } from '@/lib/dashboard/carregar-dashboard-servidor';

// Rota privada e dinâmica: nunca entra em cache compartilhado.
export const dynamic = 'force-dynamic';

export default async function DashboardPage() {
  let inicial = null;
  const { sb, user } = await usuarioDoServidor();
  if (sb && user) {
    try { inicial = await carregarDashboardServidor(sb, user.id); } catch { inicial = null; }
  }
  return <DashboardClient inicial={inicial} />;
}
