// Matriz única de papéis do workspace: a mesma que a interface usa para o menu e os guards de tela.
export const ROLE_PERMISSIONS = {
  owner: { modules: ['dashboard', 'eventos', 'contatos', 'convites', 'escalas', 'contratos', 'repertorios', 'sugestoes', 'automacoes', 'avaliacoes', 'pagamentos', 'usuarios'], can_manage_team: true, can_manage_automations: true, can_manage_finance: true, can_manage_contracts: true },
  admin: { modules: ['dashboard', 'eventos', 'contatos', 'convites', 'escalas', 'contratos', 'repertorios', 'sugestoes', 'automacoes', 'avaliacoes', 'pagamentos', 'usuarios'], can_manage_team: true, can_manage_automations: true, can_manage_finance: true, can_manage_contracts: true },
  financeiro: { modules: ['dashboard', 'contratos', 'pagamentos', 'contatos'], can_manage_team: false, can_manage_automations: false, can_manage_finance: true, can_manage_contracts: true },
  operacional: { modules: ['dashboard', 'eventos', 'contatos', 'convites', 'escalas', 'repertorios', 'contratos'], can_manage_team: false, can_manage_automations: false, can_manage_finance: false, can_manage_contracts: false },
  editor: { modules: ['dashboard', 'eventos', 'contatos', 'repertorios', 'sugestoes'], can_manage_team: false, can_manage_automations: false, can_manage_finance: false, can_manage_contracts: false },
  viewer: { modules: ['dashboard', 'eventos', 'contatos', 'contratos', 'repertorios'], can_manage_team: false, can_manage_automations: false, can_manage_finance: false, can_manage_contracts: false },
};

// Nomes usados pelas rotas -> módulo da matriz.
const MODULE_ALIASES = { events: 'eventos', contacts: 'contatos', contracts: 'contratos', scales: 'escalas', invites: 'convites', payments: 'pagamentos' };
const READ_ONLY_ROLES = new Set(['viewer']);
// Leituras restritas por módulo na API. As demais leituras seguem abertas aos membros do workspace.
const RESTRICTED_READ_MODULES = new Set(['pagamentos']);

export function normalizeRole(value) {
  return String(value || 'viewer').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();
}

export function getPermissions(role) {
  return ROLE_PERMISSIONS[normalizeRole(role)] || ROLE_PERMISSIONS.viewer;
}

// Decide se o papel pode executar a ação no módulo. Papel desconhecido vale como visualizador.
export function canUseModule({ role, moduleKey, actionKey = 'read' }) {
  if (!moduleKey) return true;
  const key = normalizeRole(role);
  const moduleName = MODULE_ALIASES[moduleKey] || moduleKey;
  const hasModule = getPermissions(key).modules.includes(moduleName);
  if (actionKey === 'read') return hasModule || !RESTRICTED_READ_MODULES.has(moduleName);
  return hasModule && Object.hasOwn(ROLE_PERMISSIONS, key) && !READ_ONLY_ROLES.has(key);
}
