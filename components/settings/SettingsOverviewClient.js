'use client';

import Link from 'next/link';
import { Building2, CircleUser, Compass, CreditCard, Plug, ShieldCheck, Users } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import useWorkspaceMe from '@/hooks/useWorkspaceMe';
import useCurrentWorkspace from '@/hooks/useCurrentWorkspace';
import { useOnboardingFlow } from '@/components/onboarding/OnboardingFlowProvider';
import { normalizeRoleLabel } from '@/components/admin/shell/userDisplay';

const ITENS = [
  { chave: 'conta', title: 'Conta', icone: CircleUser, href: '/settings/account', description: 'Perfil, senha e preferências' },
  { chave: 'workspace', title: 'Workspace', icone: Building2, href: '/settings/workspace', description: 'Nome, identidade e suporte' },
  { chave: 'onboarding', title: 'Onboarding', icone: Compass, href: '/settings/onboarding', description: 'Primeiros passos e progresso' },
  { chave: 'equipe', title: 'Equipe', icone: Users, href: '/configuracoes/equipe', description: 'Convites, cargos e permissões' },
  { chave: 'assinatura', title: 'Assinatura', icone: CreditCard, href: '/settings/billing', description: 'Plano, cobrança e situação' },
  { chave: 'seguranca', title: 'Segurança', icone: ShieldCheck, href: '/settings/security', description: 'Sessões, auditoria e proteção' },
  { chave: 'integracoes', title: 'Integrações', icone: Plug, href: '/settings/integrations', description: 'WhatsApp e canais de envio' },
];

// Situação de cada item só com o que o painel já carregou (conta, workspace e, se aberto, o onboarding).
// Sem dado, fica a descrição: nada aqui é inventado.
function lerSituacoes({ temConta, nome, workspaceNome, workspaceStatus, planKey, role, onboarding }) {
  const sit = {};

  if (nome) sit.conta = { texto: nome };
  else if (temConta) sit.conta = { texto: 'Falta o seu nome', pede: 'Completar' };

  if (workspaceNome) {
    const ativo = !workspaceStatus || workspaceStatus === 'active';
    sit.workspace = ativo ? { texto: `${workspaceNome}, ativo` } : { texto: `${workspaceNome}, inativo`, pede: 'Rever' };
  }

  if (onboarding?.ok) {
    if (onboarding.completed) sit.onboarding = { texto: 'Concluído' };
    else if (onboarding.skipped) sit.onboarding = { texto: 'Pulado, dá para retomar' };
    else sit.onboarding = { texto: 'Em andamento', pede: 'Continuar' };
  }

  if (role) sit.equipe = { texto: `Seu acesso: ${normalizeRoleLabel(role)}` };

  if (planKey === 'internal') sit.assinatura = { texto: 'Plano interno, sem cobrança' };
  else if (planKey) sit.assinatura = { texto: `Plano ${planKey.charAt(0).toUpperCase()}${planKey.slice(1)}` };

  return sit;
}

function Disjuntor({ item, situacao }) {
  const Icone = item.icone;
  return (
    <li className="hx-disjuntor" data-pede={situacao?.pede ? '' : undefined}>
      <Link href={item.href}>
        <i aria-hidden="true"><Icone size={20} strokeWidth={1.9} /></i>
        <span><b>{item.title}</b><small>{situacao?.texto || item.description}</small></span>
        {situacao?.pede ? <span className="hx-selo-amb">{situacao.pede}</span> : <em aria-hidden="true">›</em>}
      </Link>
    </li>
  );
}

export default function SettingsOverviewClient() {
  const { profile, user } = useAuth();
  const { workspaceMe, role, loading: carregandoMe } = useWorkspaceMe();
  const { workspace, loading: carregandoWorkspace } = useCurrentWorkspace();
  const { status: onboarding } = useOnboardingFlow();

  const carregando = carregandoMe || carregandoWorkspace;
  const situacoes = carregando
    ? {}
    : lerSituacoes({
      temConta: Boolean(profile || workspaceMe?.user),
      nome: String(profile?.name || workspaceMe?.user?.name || user?.user_metadata?.name || '').trim(),
      workspaceNome: workspace?.displayName && workspace.displayName !== 'Workspace' ? workspace.displayName : '',
      workspaceStatus: String(workspaceMe?.workspace?.status || workspace?.workspace?.status || '').toLowerCase(),
      planKey: String(workspaceMe?.workspace?.plan_key || workspace?.workspace?.plan_key || '').toLowerCase(),
      role: role || workspaceMe?.role || workspace?.role || '',
      onboarding,
    });

  return (
    <>
      <ul className="hx-disjuntores">
        {ITENS.map((item) => <Disjuntor key={item.chave} item={item} situacao={situacoes[item.chave]} />)}
      </ul>
      <p className="hx-disjuntores-rodape">White-label (domínio e marca própria): em breve.</p>
    </>
  );
}
