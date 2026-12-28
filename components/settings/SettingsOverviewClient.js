'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Building2, CircleUser, Compass, CreditCard, Plug, ShieldCheck, Shirt, Users } from 'lucide-react';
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
  { chave: 'trajes', title: 'Trajes', icone: Shirt, href: '/configuracoes/trajes', description: 'Combinações, peças e fotos' },
  { chave: 'assinatura', title: 'Assinatura', icone: CreditCard, href: '/settings/billing', description: 'Plano, cobrança e situação' },
  { chave: 'seguranca', title: 'Segurança', icone: ShieldCheck, href: '/settings/security', description: 'Sessões, auditoria e proteção' },
  { chave: 'integracoes', title: 'Integrações', icone: Plug, href: '/settings/integrations', description: 'WhatsApp e canais de envio' },
];

// Leitura leve de um endpoint que já existe. Falha ou resposta estranha vira null:
// sem leitura, o item mostra a descrição padrão (nunca "zero" nem "desligado").
async function ler(url) {
  try {
    const resposta = await fetch(url, { cache: 'no-store' });
    if (!resposta.ok) return null;
    const dados = await resposta.json();
    return dados?.ok ? dados : null;
  } catch {
    return null;
  }
}

function lerOnboarding(onboarding) {
  if (!onboarding?.ok) return null;
  if (onboarding.completed) return { texto: 'Concluído' };
  const passos = Array.isArray(onboarding.checklist) ? onboarding.checklist : [];
  if (onboarding.skipped) return { texto: 'Pulado, dá para retomar', tom: 'apagado' };
  if (!passos.length) return { texto: 'Em andamento', pede: 'Continuar' };
  const feitos = passos.filter((passo) => passo?.done === true).length;
  return { texto: `${feitos} de ${passos.length} passos`, pede: 'Continuar' };
}

function lerCanais(canais) {
  if (!canais?.ok || !Array.isArray(canais.channels)) return null;
  // Mesmo critério da tela de canais: conta os ativos. O "status" dessa leitura não serve aqui,
  // porque ela não traz a chave do provedor e por isso marca todo canal como incompleto.
  const ligados = canais.channels.filter((canal) => canal?.is_active === true).length;
  if (ligados) return { texto: `WhatsApp ligado, ${ligados} ${ligados === 1 ? 'canal' : 'canais'}` };
  return { texto: 'Nenhum canal ligado', pede: 'Ligar' };
}

// Situação de cada item só com dado real: o que o painel já carregou (conta, workspace, papel, plano)
// e uma leitura leve (canais). Sem dado, fica a descrição: nada aqui é inventado.
function lerSituacoes({ temConta, nome, workspaceNome, workspaceStatus, planKey, role, onboarding, canais, ultimoAcesso }) {
  const sit = {};

  if (nome) sit.conta = { texto: nome };
  else if (temConta) sit.conta = { texto: 'Falta o seu nome', pede: 'Completar' };

  if (workspaceNome) {
    const ativo = !workspaceStatus || workspaceStatus === 'active';
    sit.workspace = ativo ? { texto: `${workspaceNome}, ativo` } : { texto: `${workspaceNome}, inativo`, pede: 'Rever' };
  }

  const sitOnboarding = lerOnboarding(onboarding);
  if (sitOnboarding) sit.onboarding = sitOnboarding;

  if (role) sit.equipe = { texto: `Seu acesso: ${normalizeRoleLabel(role)}` };

  if (planKey === 'internal') sit.assinatura = { texto: 'Plano interno, sem cobrança' };
  else if (planKey) sit.assinatura = { texto: `Plano ${planKey.charAt(0).toUpperCase()}${planKey.slice(1)}` };

  // Segurança: o último acesso desta conta, que a sessão já traz. Sem data, fica a descrição.
  const acesso = ultimoAcesso ? new Date(ultimoAcesso) : null;
  if (acesso && !Number.isNaN(acesso.getTime())) {
    const quando = new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }).format(acesso).replace(', ', ' às ');
    sit.seguranca = { texto: `Acesso em ${quando}` };
  }

  const sitCanais = lerCanais(canais);
  if (sitCanais) sit.integracoes = sitCanais;

  return sit;
}

function Disjuntor({ item, situacao }) {
  const Icone = item.icone;
  // Lâmpada-piloto: acesa quando há leitura em ordem, âmbar quando pede ação. Sem leitura não há lâmpada:
  // uma lâmpada apagada ao lado de "Segurança" leria como proteção desligada.
  const lampada = situacao?.pede ? 'pede' : situacao && situacao.tom !== 'apagado' ? 'ok' : undefined;
  return (
    <li className="hx-disjuntor" data-pede={situacao?.pede ? '' : undefined}>
      <Link href={item.href}>
        <i aria-hidden="true"><Icone size={20} strokeWidth={1.9} /></i>
        <span><b>{item.title}</b><small>{situacao?.texto || item.description}</small></span>
        <span className="hx-disjuntor-fim">
          {lampada ? <span className="hx-disjuntor-led" data-tom={lampada} aria-hidden="true" /> : null}
          {situacao?.pede ? <span className="hx-selo-amb">{situacao.pede}</span> : <em aria-hidden="true">›</em>}
        </span>
      </Link>
    </li>
  );
}

export default function SettingsOverviewClient() {
  const { profile, user } = useAuth();
  const { workspaceMe, role, loading: carregandoMe } = useWorkspaceMe();
  const { workspace, loading: carregandoWorkspace } = useCurrentWorkspace();
  const { status: onboardingDoPainel } = useOnboardingFlow();
  const [leituras, setLeituras] = useState({ onboarding: null, canais: null });

  const papel = String(role || workspaceMe?.role || workspace?.role || '').toLowerCase();
  // A lista de canais é de quem administra o workspace; para os demais papéis nem pergunta.
  const podeLerCanais = papel === 'owner' || papel === 'admin';
  const jaTemOnboarding = Boolean(onboardingDoPainel?.ok);

  // Depois da primeira pintura, uma leitura leve (canais); a lista não espera por ela.
  useEffect(() => {
    if (carregandoMe) return undefined;
    let vivo = true;
    Promise.all([
      // O progresso do onboarding só é mostrado quando o painel já o carregou: a leitura dele cria
      // uma linha no banco para workspace sem progresso, e abrir Configurações não deve gravar nada.
      null,
      podeLerCanais ? ler('/api/automation/channels') : null,
    ]).then(([onboarding, canais]) => {
      if (vivo) setLeituras({ onboarding, canais });
    });
    return () => {
      vivo = false;
    };
  }, [carregandoMe, jaTemOnboarding, podeLerCanais]);

  const carregando = carregandoMe || carregandoWorkspace;
  const situacoes = carregando
    ? {}
    : lerSituacoes({
      temConta: Boolean(profile || workspaceMe?.user),
      nome: String(profile?.name || workspaceMe?.user?.name || user?.user_metadata?.name || '').trim(),
      workspaceNome: workspace?.displayName && workspace.displayName !== 'Workspace' ? workspace.displayName : '',
      workspaceStatus: String(workspaceMe?.workspace?.status || workspace?.workspace?.status || '').toLowerCase(),
      planKey: String(workspaceMe?.workspace?.plan_key || workspace?.workspace?.plan_key || '').toLowerCase(),
      role: papel,
      onboarding: jaTemOnboarding ? onboardingDoPainel : leituras.onboarding,
      canais: leituras.canais,
      ultimoAcesso: user?.last_sign_in_at || '',
    });

  return (
    <ul className="hx-disjuntores">
      {ITENS.map((item) => <Disjuntor key={item.chave} item={item} situacao={situacoes[item.chave]} />)}
      <li className="hx-disjuntor-rodape">White-label (domínio e marca própria): em breve.</li>
    </ul>
  );
}
