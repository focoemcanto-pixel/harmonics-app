'use client';

import AdminShell from '@/components/layout/AdminShell';
import InboxClient from '@/components/inbox/InboxClient';
import NaraContractChangePreview from '@/components/inbox/NaraContractChangePreview';
import useWorkspaceMe from '@/hooks/useWorkspaceMe';

const ADMIN_ROLES = new Set(['owner', 'admin', 'administrador']);

export default function InboxPage() {
  const { role } = useWorkspaceMe();
  const normalizedRole = String(role || '').toLowerCase();
  const showPreview = normalizedRole === 'owner' && process.env.NEXT_PUBLIC_NARA_CONTRACT_CHANGE_PREVIEW === 'true';
  return (
    <AdminShell pageTitle="Inbox WhatsApp" activeItem="inbox" mobileSubtitle="Atendimento IA + equipe">
      {showPreview && <NaraContractChangePreview />}
      <InboxClient canAdmin={ADMIN_ROLES.has(normalizedRole)} />
    </AdminShell>
  );
}
