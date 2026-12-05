import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import { AccountEntryFrame } from './AccountEntryFrame';

export function AccountLoading({ message }: { message: string }) {
  const main = useRef<HTMLElement>(null);
  const illustrated = useLocation().pathname.startsWith('/login/');
  useEffect(() => { main.current?.focus({ preventScroll: true }); }, [message]);

  return <main id="main-content" className={illustrated ? 'site-width account-main account-entry-main' : 'site-width account-main'} tabIndex={-1} ref={main} aria-describedby="account-loading-status">
    <div className="account-loading" aria-hidden="true">
      <div className="skeleton skeleton-back" />
      <AccountEntryFrame illustrated={illustrated}>
        <div className="account-card">
          <div className="skeleton skeleton-icon" />
          <div className="skeleton skeleton-heading" />
          <div className="skeleton skeleton-line" />
          <div className="skeleton skeleton-field" />
          <div className="skeleton skeleton-field" />
          <div className="skeleton skeleton-action" />
        </div>
      </AccountEntryFrame>
    </div>
    <p className="account-load-status" id="account-loading-status" role="status">{message}</p>
  </main>;
}
