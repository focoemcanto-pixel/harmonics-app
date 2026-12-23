'use client';

import { Search } from 'lucide-react';

// Topo do celular: workspace + título da tela e ações da página. A navegação fica na barra inferior.
export default function AdminMobileTopbar({ title, actions, subtitle, workspaceName, workspaceLoading = false, onOpenSearch }) {
  const brandingName = workspaceLoading ? 'Carregando…' : workspaceName || 'Workspace';

  return (
    <header className="sticky top-0 z-[80] bg-[linear-gradient(#392078,rgba(47,28,101,.94))] shadow-[0_1px_0_rgba(190,170,255,.3),0_8px_16px_rgba(2,3,12,.35)] px-4 pb-2.5 pt-[calc(env(safe-area-inset-top,0px)+10px)] md:hidden">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="truncate text-[13px] text-[var(--hx-text-2)]">
            {brandingName}
          </div>
          <div className="mt-0.5 truncate text-[22px] font-medium leading-tight tracking-[-0.02em] text-[var(--hx-text)]">{title}</div>
          {subtitle ? <div className="mt-0.5 truncate text-[12px] text-[var(--hx-text-2)]">{subtitle}</div> : null}
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {actions ? <div className="shrink-0 touch-manipulation">{actions}</div> : null}
          <button
            type="button"
            aria-label="Buscar tela"
            onClick={onOpenSearch}
            className="flex h-11 w-11 touch-manipulation items-center justify-center hx-redondo active:scale-[0.97]"
          >
            <Search size={18} aria-hidden="true" />
          </button>
        </div>
      </div>
    </header>
  );
}
