import AdminShell from '@/components/layout/AdminShell';
import SettingsOverviewClient from '@/components/settings/SettingsOverviewClient';

export const dynamic = 'force-dynamic';

export default function SettingsOverviewPage() {
  return (
    <AdminShell pageTitle="Configurações" activeItem="settings">
      <h1 className="hx-titulo mb-4 hidden md:block">Configurações</h1>
      <SettingsOverviewClient />
    </AdminShell>
  );
}
