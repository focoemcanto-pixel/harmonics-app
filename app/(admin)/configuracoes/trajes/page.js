import AdminShell from '@/components/layout/AdminShell';
import TrajesClient from '@/components/trajes/TrajesClient';

export const dynamic = 'force-dynamic';

export default function TrajesPage() {
  return (
    <AdminShell pageTitle="Trajes" activeItem="settings">
      <h1 className="hx-titulo mb-3 hidden md:block">Trajes</h1>
      <TrajesClient />
    </AdminShell>
  );
}
