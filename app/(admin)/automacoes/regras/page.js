import AdminShell from '@/components/layout/AdminShell';
import RegrasPageClient from '@/components/automacoes/RegrasPageClient';

export default function RegrasPage() {
  return (
    <AdminShell pageTitle="Regras" activeItem="automacoes">
      <RegrasPageClient />
    </AdminShell>
  );
}
