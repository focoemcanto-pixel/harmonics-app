import Link from 'next/link';
import { Building2, CircleUser, Compass, CreditCard, Palette, Plug, ShieldCheck, Users } from 'lucide-react';
import AdminShell from '@/components/layout/AdminShell';

export const dynamic = 'force-dynamic';

const SETTINGS_CARDS = [
  {
    title: 'Conta',
    icone: CircleUser,
    href: '/settings/account',
    description: 'Perfil, senha e preferências',
  },
  {
    title: 'Workspace',
    icone: Building2,
    href: '/settings/workspace',
    description: 'Nome, identidade, suporte e exclusão',
  },
  {
    title: 'Onboarding',
    icone: Compass,
    href: '/settings/onboarding',
    description: 'Primeiros passos e progresso',
  },
  {
    title: 'Equipe',
    icone: Users,
    href: '/configuracoes/equipe',
    description: 'Convites, cargos e permissões',
  },
  {
    title: 'Assinatura',
    icone: CreditCard,
    href: '/settings/billing',
    description: 'Plano, cobrança e situação',
  },
  {
    title: 'Segurança',
    icone: ShieldCheck,
    href: '/settings/security',
    description: 'Sessões, auditoria e proteção',
  },
  {
    title: 'Integrações',
    icone: Plug,
    href: '/settings/integrations',
    description: 'WhatsApp e canais de envio',
  },
  {
    title: 'White-label',
    icone: Palette,
    href: '/settings/white-label',
    description: 'Domínio e marca própria',
    disabled: true,
  },
];

function Disjuntor({ item }) {
  const Icone = item.icone;
  const conteudo = (
    <>
      <i aria-hidden="true"><Icone size={20} strokeWidth={1.9} /></i>
      <span><b>{item.title}</b><small>{item.description}</small></span>
      <em aria-hidden="true">{item.disabled ? 'Em breve' : '›'}</em>
    </>
  );
  if (item.disabled) return <li className="hx-disjuntor" data-desligado><div>{conteudo}<span className="sr-only">Ainda não liberado</span></div></li>;
  return <li className="hx-disjuntor"><Link href={item.href}>{conteudo}</Link></li>;
}

export default function SettingsOverviewPage() {
  return (
    <AdminShell pageTitle="Configurações" activeItem="settings">
      <h1 className="hx-titulo mb-4 hidden md:block">Configurações</h1>
      <ul className="hx-disjuntores">
        {SETTINGS_CARDS.map((item) => <Disjuntor key={item.title} item={item} />)}
      </ul>
    </AdminShell>
  );
}
