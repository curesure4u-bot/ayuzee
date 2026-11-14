import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import type { WalletSource, WalletStatus } from './model';
import { WalletError } from './gateway';
import { formatWalletAmount } from './format';
import './wallet.css';

export function WalletPanel({ source, contextKey, review = false }: {
  source: WalletSource; contextKey: string; review?: boolean;
}) {
  const [unit, setUnit] = useState<WalletStatus['unit']>('INR_PAISE');
  const [page, setPage] = useState(1);
  const result = useQuery({
    queryKey: ['wallet-status', contextKey, unit, page],
    queryFn: ({ signal }) => source.status(unit, page, signal),
    retry: false, gcTime: 0, staleTime: 0, refetchOnWindowFocus: false,
  });
  const error = result.error instanceof WalletError ? result.error : new WalletError('network');
  // Never display a previous balance during refresh, identity change or failure.
  const data = !result.isFetching && !result.isError ? result.data : undefined;
  return <section className="wallet-panel" aria-labelledby="wallet-panel-title">
    <header className="wallet-heading">
      <div><p className="wallet-eyebrow">{review ? 'Local review · fictional balances' : 'Read-only preview'}</p>
        <h2 id="wallet-panel-title">Your recorded wallet</h2>
        <p>Review your own recorded balance and activity. Payments, withdrawals and redemptions are unavailable here.</p>
      </div>
      <Link className="wallet-link" to="/account">Your account</Link>
    </header>
    <div className="wallet-toolbar">
      <label>Balance type<select value={unit} onChange={event => { setUnit(event.target.value as WalletStatus['unit']); setPage(1); }}>
        <option value="INR_PAISE">Money · INR</option><option value="COIN">Coins</option>
      </select></label>
      <button type="button" disabled={result.isFetching} onClick={() => { void result.refetch(); }}>Refresh balance</button>
    </div>
    <p className="wallet-note">Money and coins are separate. Coins are not shown as cash or an amount you can withdraw.</p>
    {result.isFetching ? <div className="wallet-message" role="status">Checking your recorded balance…</div>
      : result.isError ? <div className="wallet-message" role="alert"><h3>{error.kind === 'unavailable' ? 'Wallet services unavailable' : 'Balance unavailable'}</h3><p>{error.message}</p>
        {error.kind === 'access' ? <Link className="wallet-link" to="/account">Check your account access</Link>
          : <button type="button" onClick={() => { void result.refetch(); }}>Try again</button>}
      </div>
        : data && !data.initialized ? <div className="wallet-message"><h3>Balance not available yet</h3><p>This account does not yet have a verified recorded balance. An existing wallet balance will appear only after it has been checked.</p></div>
          : data ? <>
            <section className="wallet-balance" aria-label="Recorded balance"><p>{unit === 'COIN' ? 'Recorded coins' : 'Recorded money balance'}</p>
              <p className="wallet-value">{formatWalletAmount(data.balance!, unit)}</p><p>For your account only</p>
            </section>
            <section className="wallet-history" aria-labelledby="wallet-history-title"><h3 id="wallet-history-title">Recorded activity</h3>
              {data.entries.length === 0 ? <p>{page > 1 ? 'There is no activity on this page. Return to the previous page or refresh.' : 'No recorded activity yet.'}</p>
                : <ol>{data.entries.map(entry => <li key={entry.id}>
                  <div><p className="wallet-entry-title">{entry.purpose === 'fixture_credit' ? 'Test credit' : 'Test debit'}</p>
                    <time dateTime={entry.created_at}>{new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata' }).format(new Date(entry.created_at))} IST</time>
                  </div>
                  <p className="wallet-entry-amount">{formatWalletAmount(entry.amount, unit)}</p>
                </li>)}</ol>}
              <nav className="wallet-pagination" aria-label="Wallet activity pages"><button type="button" disabled={page <= 1} onClick={() => setPage(current => current - 1)}>Previous page</button>
                <span aria-live="polite">Page {page}</span><button type="button" disabled={!data.hasMore || page >= 1000} onClick={() => setPage(current => current + 1)}>Next page</button>
              </nav>
            </section>
          </> : null}
  </section>;
}
