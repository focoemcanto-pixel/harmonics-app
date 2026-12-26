import { Suspense } from 'react';
import { shareMetadata } from '@/lib/share/preview.mjs';
import MemberStartupShell from '../../components/membro/MemberStartupShell';
import MemberRouteShell from '../../components/membro/MemberRouteShell';
import '../../components/membro/cortejo/cortejo.css';

// App instalado a partir do portal do membro abre sempre em /membro (manifest e escopo próprios),
// nunca no painel administrativo do manifest global.
export const metadata = {
  ...shareMetadata('membro'),
  manifest: '/membro.webmanifest',
  appleWebApp: {
    capable: true,
    title: 'Harmonics Membro',
    statusBarStyle: 'black-translucent',
  },
};

export default function MemberLayout({ children }) {
  return <Suspense fallback={<MemberStartupShell />}><MemberRouteShell>{children}</MemberRouteShell></Suspense>;
}
