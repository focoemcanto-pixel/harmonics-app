import Link from 'next/link';
import AdminShell from '@/components/layout/AdminShell';

export const dynamic = 'force-dynamic';

const SETTINGS_CARDS = [
  {
    title: 'Conta',
    href: '/settings/account',
    description: 'Perfil, senha e preferências',
  },
  {
    title: 'Workspace',
    href: '/settings/workspace',
    description: 'Nome, identidade, suporte e exclusão',
  },
  {
    title: 'Onboarding',
    href: '/settings/onboarding',
    description: 'Primeiros passos e progresso',
  },
  {
    title: 'Equipe',
    href: '/configuracoes/equipe',
    description: 'Convites, cargos e permissões',
  },
  {
    title: 'Assinatura',
    href: '/settings/billing',
    description: 'Plano, cobrança e situação',
  },
  {
    title: 'Segurança',
    href: '/settings/security',
    description: 'Sessões, auditoria e proteção',
  },
  {
    title: 'Integrações',
    href: '/settings/integrations',
    description: 'WhatsApp e canais de envio',
  },
  {
    title: 'White-label',
    href: '/settings/white-label',
    description: 'Domínio e marca própria, ainda não liberado',
    disabled: true,
  },
];

function Disjuntor({ item, numero }) {
  const conteudo = (
    <>
      <i aria-hidden="true" />
      <span><b>{item.title}</b><small>{item.description}</small></span>
      <em aria-hidden="true">{numero}</em>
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
        {SETTINGS_CARDS.map((item, i) => <Disjuntor key={item.title} item={item} numero={i + 1} />)}
      </ul>
    </AdminShell>
  );
}
