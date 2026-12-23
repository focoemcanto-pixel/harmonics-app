'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Ellipsis } from 'lucide-react';
import NavIcon from '@/components/admin/shell/NavIcon';
import { isPathInItem } from '@/lib/admin/navigation';

// Barra inferior do celular/PWA: atalhos principais + "Mais" (todos os módulos permitidos).
export default function AdminBottomNav({ items = [], onOpenMore, moreActive = false, onPrefetch }) {
  const pathname = usePathname();
  const anyPrimaryActive = items.some((item) => isPathInItem(pathname, item));

  const itemClass = (active) =>
    `flex min-h-[60px] flex-1 touch-manipulation flex-col items-center justify-center gap-1 relative rounded-[10px] text-[14px] font-medium transition active:scale-[0.97] ${
      active ? 'text-white' : 'text-[var(--hx-text-2)]'
    }`;

  const iconWrap = (active) =>
    `flex h-6 w-12 items-center justify-center ${active ? 'text-white' : ''}`;

  return (
    <nav
      aria-label="Navegação principal"
      className="hx-casco hx-dock fixed inset-x-2.5 bottom-[calc(env(safe-area-inset-bottom,0px)*0.6+8px)] z-[85] px-1 md:hidden"
    >
      <div className="mx-auto flex max-w-lg items-stretch gap-1">
        {items.map((item) => {
          const active = isPathInItem(pathname, item);
          return (
            <Link
              key={item.key}
              href={item.href}
              prefetch={false}
              onTouchStart={() => onPrefetch?.(item.href)}
              aria-current={active ? 'page' : undefined}
              className={itemClass(active)}
            >
              <span className={iconWrap(active)}>
                <NavIcon name={item.icon} size={21} />
              </span>
              <span className="max-w-full truncate px-1">{item.label}</span>
            </Link>
          );
        })}
        <button
          type="button"
          data-onboarding-tour="mobile-more"
          aria-label="Mais: abrir todos os módulos"
          data-ativo={moreActive || !anyPrimaryActive}
          onClick={onOpenMore}
          className={itemClass(moreActive || !anyPrimaryActive)}
        >
          <span className={iconWrap(moreActive || !anyPrimaryActive)}>
            <Ellipsis size={21} aria-hidden="true" />
          </span>
          <span>Mais</span>
        </button>
      </div>
    </nav>
  );
}
