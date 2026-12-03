import { Suspense } from 'react';
import MemberStartupShell from '../../components/membro/MemberStartupShell';

// App instalado a partir do portal do membro abre sempre em /membro (manifest e escopo próprios),
// nunca no painel administrativo do manifest global.
export const metadata = {
  manifest: '/membro.webmanifest',
  appleWebApp: {
    capable: true,
    title: 'Harmonics Membro',
    statusBarStyle: 'black-translucent',
  },
};

export default function MemberLayout({ children }) {
  return <Suspense fallback={<MemberStartupShell />}>{children}</Suspense>;
}
