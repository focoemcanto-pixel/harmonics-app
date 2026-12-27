// Homologação do Membro 2.0 com dados fictícios (autorização do dono, 27/12). Só fora da produção; retirar antes de publicar.
import { headers } from 'next/headers';
import { notFound } from 'next/navigation';
import { homologacaoPermitida } from '@/lib/membro/homologacao-host.mjs';
import Homologacao from './Homologacao';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Homologação · Harmonics Membro 2.0', robots: { index: false, follow: false } };
export const viewport = { themeColor: '#100B1B', colorScheme: 'dark' };

export default async function Page() {
  const h = await headers();
  if (!homologacaoPermitida(h.get('x-forwarded-host') || h.get('host'))) notFound();
  return <Homologacao />;
}
