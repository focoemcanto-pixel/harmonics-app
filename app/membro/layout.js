import { Suspense } from 'react';
import { preload } from 'react-dom';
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

// Cor do sistema (barra de status/fundo do PWA) igual à base Amethyst: nenhum quadro claro antes da abertura.
export const viewport = { themeColor: '#100B1B', colorScheme: 'dark' };

export default function MemberLayout({ children }) {
  // A cena da abertura chega junto do HTML (43 KB), para o primeiro quadro já ter o cortejo.
  preload('/membro/cortejo/poster-mini.jpg', { as: 'image', fetchPriority: 'high' });
  return <Suspense fallback={<MemberStartupShell />}><MemberRouteShell>{children}</MemberRouteShell></Suspense>;
}
