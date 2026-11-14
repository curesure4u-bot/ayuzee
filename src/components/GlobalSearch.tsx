import { useEffect, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { Search } from 'lucide-react';
import { CommandDialog, CommandEmpty, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { useAccountSession } from '@/features/accounts/accountService';
import { identityFromAccount } from '@/features/access/accountIdentity';
import { navigationEntries } from '@/features/access/navigation';
export default function GlobalSearch() {
  const state = useAccountSession(), identity = identityFromAccount(state), location = useLocation(), navigate = useNavigate(), [params] = useSearchParams();
  const [open, setOpen] = useState(false);
  const items = navigationEntries(identity, location.pathname, params.get('workspace'));
  useEffect(() => { setOpen(false); }, [location.pathname, state.session?.user.id, state.revision]);
  useEffect(() => { function key(event: KeyboardEvent) { if (event.key === 'k' && (event.metaKey || event.ctrlKey)) { event.preventDefault(); setOpen(value => !value); } } document.addEventListener('keydown', key); return () => document.removeEventListener('keydown', key); }, []);
  return <><button type="button" onClick={() => setOpen(true)} className="inline-flex min-h-12 items-center gap-2 rounded-lg border px-4 text-base"><Search aria-hidden="true" size={20}/>Search your areas</button><CommandDialog open={open} onOpenChange={setOpen}><CommandInput aria-label="Search available pages" placeholder="Search available pages…"/><CommandList><CommandEmpty>No available pages match.</CommandEmpty>{items.map(item => <CommandItem key={item.path} value={item.label} onSelect={() => { setOpen(false); navigate(item.path); }}>{item.label}</CommandItem>)}</CommandList></CommandDialog></>;
}
