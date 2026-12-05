import type { ReactNode } from 'react';

export function AccountEntryFrame({ children, illustrated }: { children: ReactNode; illustrated: boolean }) {
  if (!illustrated) return children;

  return <div className="account-entry">
    {children}
    <div className="account-entry-art" aria-hidden="true" />
  </div>;
}
