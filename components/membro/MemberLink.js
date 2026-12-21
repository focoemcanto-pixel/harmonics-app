'use client';

import { createContext, useContext } from 'react';
import Link from 'next/link';

export const MemberNavigation = createContext(null);

export default function MemberLink({ href, ...props }) {
  const navigate = useContext(MemberNavigation);
  return (
    <Link
      {...props}
      href={href}
      prefetch={navigate ? false : undefined}
      onNavigate={event => {
        if (!navigate) return;
        event.preventDefault();
        navigate(href);
      }}
    />
  );
}
