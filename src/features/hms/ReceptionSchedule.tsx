import { useRef, useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarDays, Check, ClipboardList, Clock, MapPin, Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';

type Status = 'available' | 'booked' | 'checked_in';
type Action = 'book' | 'check_in' | 'cancel';

export interface ReceptionSlot {
  id: string;
  startsAt: string;
  practitioner: string;
  status: Status;
  appointment: { id: string; patientName: string } | null;
}

export interface ReceptionSource {
  list(branch: string, day: string, signal: AbortSignal): Promise<{
    slots: ReceptionSlot[];
    patients: { id: string; name: string; reference: string }[];
  }>;
  change(branch: string, slot: string, command:
    | { action: 'book'; patientId: string; requestId: string }
    | { action: 'check_in' | 'cancel'; appointmentId: string }): Promise<void>;
}

const timeZone = 'Asia/Kolkata';
const today = () => new Intl.DateTimeFormat('en-CA', { timeZone, dateStyle: 'short' })
  .format(new Date());
const time = new Intl.DateTimeFormat('en-IN', { timeZone, hour: 'numeric', minute: '2-digit' });
const date = new Intl.DateTimeFormat('en-IN', { timeZone, weekday: 'long', day: 'numeric', month: 'long' });
const status = { available: 'Available', booked: 'Booked', checked_in: 'Checked in' } as const;
const verb = { book: 'Book appointment', check_in: 'Check in', cancel: 'Cancel appointment' } as const;
const outcome = { book: 'Appointment booked.', check_in: 'Patient checked in.', cancel: 'Appointment cancelled.' } as const;
const input = 'min-h-11 min-w-0 rounded-lg border border-slate-300 bg-white px-3 text-base focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-800';
const actionButton = 'min-h-11 rounded-lg bg-teal-800 text-white hover:bg-teal-900';
const statusColor = { available: 'bg-slate-100 text-slate-700', booked: 'bg-blue-50 text-blue-800', checked_in: 'bg-emerald-50 text-emerald-800' };

export function ReceptionSchedule({ branches, source }: {
  branches: readonly { id: string; name: string }[];
  source: ReceptionSource;
}) {
  const [branchId, setBranch] = useState(branches[0]?.id);
  const branch = branches.find(item => item.id === branchId) ?? branches[0];
  return <main id="main-content" className="min-h-[70vh] bg-slate-50 text-slate-950">
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-8 sm:py-12">
      <header className="mb-7 flex flex-wrap items-end justify-between gap-5">
        <div>
          <p className="mb-2 flex items-center gap-2 text-sm font-semibold text-teal-800">
            <ClipboardList aria-hidden="true" size={18} /> HMS reception
          </p>
          <h1 className="text-4xl font-semibold tracking-tight sm:text-5xl">Appointments</h1>
          <p className="mt-2 text-base text-slate-600">Book slots and check in arriving patients.</p>
        </div>
        {branch && <label className="grid w-full gap-1.5 text-sm font-semibold sm:w-auto">
          <span className="flex items-center gap-1.5"><MapPin aria-hidden="true" size={16} /> Branch</span>
          <select className={input} value={branch.id} onChange={event => setBranch(event.target.value)}>
            {branches.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select>
        </label>}
      </header>
      {branch ? <BranchSchedule key={branch.id} branch={branch.id} source={source} />
        : <p role="status">No branches are assigned to your workspace.</p>}
    </div>
  </main>;
}

function BranchSchedule({ branch, source }: { branch: string; source: ReceptionSource }) {
  const [day, setDay] = useState(today);
  const [filter, setFilter] = useState<Status | 'all'>('all');
  const [intent, setIntent] = useState<{ slot: ReceptionSlot; action: Action } | null>(null);
  const [notice, setNotice] = useState('');
  const opener = useRef<HTMLButtonElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const queryClient = useQueryClient();
  const queryKey = ['hms-reception-schedule', branch, day];
  const schedule = useQuery({
    queryKey,
    queryFn: ({ signal }) => source.list(branch, day, signal),
    retry: false,
  });
  const slots = schedule.data?.slots ?? [];
  const shown = filter === 'all' ? slots : slots.filter(slot => slot.status === filter);

  function openDialog(button: HTMLButtonElement, slot: ReceptionSlot, action: Action) {
    opener.current = button;
    setIntent({ slot, action });
  }

  return <>
    <section aria-label="Schedule filters" className="mb-5 flex flex-wrap items-end gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <label className="grid gap-1.5 text-sm font-semibold">
        <span className="flex items-center gap-1.5"><CalendarDays aria-hidden="true" size={16} /> Schedule date</span>
        <input type="date" className={input} value={day} onChange={event => {
          const value = event.target.value;
          if (/^\d{4}-\d{2}-\d{2}$/.test(value)) { setDay(value); setNotice(''); }
        }} />
      </label>
      <label className="grid min-w-36 gap-1.5 text-sm font-semibold">
        Appointment status
        <select className={input} value={filter} onChange={event => setFilter(event.target.value as typeof filter)}>
          <option value="all">All statuses</option>
          {Object.entries(status).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
        </select>
      </label>
    </section>
    <section aria-labelledby="schedule-heading" className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 p-4 sm:px-6">
        <h2 ref={heading} tabIndex={-1} id="schedule-heading" className="text-lg font-semibold">{date.format(new Date(day + 'T12:00:00+05:30'))}</h2>
        <span className="flex items-center gap-2 text-sm text-slate-600"><Clock aria-hidden="true" size={16} /> India Standard Time</span>
      </header>
      {notice && <p role="status" className="flex items-center gap-2 bg-emerald-50 px-6 py-3 text-sm font-semibold text-emerald-900"><Check aria-hidden="true" size={16} />{notice}</p>}
      {schedule.isPending && <p role="status" className="p-6">Loading appointments…</p>}
      {schedule.isError && <div role="alert" className="space-y-3 p-6">
        <p>The schedule could not be loaded.</p>
        <Button variant="outline" onClick={() => void schedule.refetch()}>Try again</Button>
      </div>}
      {schedule.isSuccess && (shown.length ? <ul className="divide-y divide-slate-200">
        {shown.map(slot => <li key={slot.id} className="grid gap-3 px-4 py-4 sm:grid-cols-[7rem_minmax(0,1fr)_8rem_auto] sm:items-center sm:px-6">
          <time className="font-semibold tabular-nums" dateTime={slot.startsAt}>{time.format(new Date(slot.startsAt))}</time>
          <div>
            <p className="font-semibold">{slot.practitioner}</p>
            {slot.appointment && <p className="mt-0.5 text-sm text-slate-600">{slot.appointment.patientName}</p>}
          </div>
          <span className={`w-fit rounded-full px-2.5 py-1 text-sm font-medium ${statusColor[slot.status]}`}>{status[slot.status]}</span>
          <div className="flex flex-wrap gap-2 sm:justify-end">
            {slot.status === 'available' && <Button className={actionButton}
              onClick={event => openDialog(event.currentTarget, slot, 'book')}>Book slot</Button>}
            {slot.status === 'booked' && <>
              <Button className={actionButton} onClick={event => openDialog(event.currentTarget, slot, 'check_in')}>Check in</Button>
              <Button className="min-h-11" variant="outline" onClick={event => openDialog(event.currentTarget, slot, 'cancel')}>Cancel</Button>
            </>}
          </div>
        </li>)}
      </ul> : <p className="p-6 text-slate-600">{slots.length ? 'No slots match this status.' : 'No appointment slots are scheduled for this date.'}</p>)}
    </section>
    {intent && <AppointmentDialog intent={intent} patients={schedule.data?.patients ?? []}
      change={command => source.change(branch, intent.slot.id, command)}
      close={() => setIntent(null)}
      restoreFocus={() => (opener.current?.isConnected ? opener.current : heading.current)?.focus()}
      onSaved={async () => {
        setNotice(outcome[intent.action]);
        await queryClient.invalidateQueries({ queryKey });
        setIntent(null);
      }} />}
  </>;
}

type Change = Parameters<ReceptionSource['change']>[2];

function AppointmentDialog({ intent, patients, change, close, restoreFocus, onSaved }: {
  intent: { slot: ReceptionSlot; action: Action };
  patients: Awaited<ReturnType<ReceptionSource['list']>>['patients'];
  change: (command: Change) => Promise<void>;
  close: () => void;
  restoreFocus: () => void;
  onSaved: () => Promise<void>;
}) {
  const [patient, setPatient] = useState('');
  const [search, setSearch] = useState('');
  const [requestId] = useState(() => crypto.randomUUID());
  const [submitted, setSubmitted] = useState(false);
  const mutation = useMutation({ mutationFn: change, onSuccess: onSaved });
  const { action, slot } = intent;
  const matches = patients.filter(item => `${item.name} ${item.reference}`.toLowerCase().includes(search.trim().toLowerCase()));
  function submit(event: FormEvent) {
    event.preventDefault();
    if (mutation.isPending) return;
    if (action === 'book' && patient) {
      setSubmitted(true);
      mutation.mutate({ action, patientId: patient, requestId });
    }
    if (action !== 'book' && slot.appointment) mutation.mutate({ action, appointmentId: slot.appointment.id });
  }
  return <Dialog open onOpenChange={open => { if (!open && !mutation.isPending) close(); }}>
    <DialogContent className="max-h-[90dvh] overflow-y-auto rounded-xl" onCloseAutoFocus={event => {
      event.preventDefault();
      restoreFocus();
    }}>
      <DialogHeader>
        <DialogTitle>{verb[action]}</DialogTitle>
        <DialogDescription>{slot.practitioner} · {date.format(new Date(slot.startsAt))} · {time.format(new Date(slot.startsAt))}</DialogDescription>
      </DialogHeader>
      <form onSubmit={submit} className="space-y-4">
        {action === 'book' ? <>
          <label className="grid gap-1.5 text-sm font-semibold">
            <span className="flex items-center gap-1.5"><Search aria-hidden="true" size={16} /> Find a patient</span>
            <input value={search} className={input} onChange={event => { setSearch(event.target.value); setPatient(''); }}
              placeholder="Name or patient number" disabled={submitted} />
          </label>
          <label className="grid gap-1.5 text-sm font-semibold">
            Patient
            <select required className={input} value={patient} disabled={submitted}
              onChange={event => setPatient(event.target.value)}>
              <option value="">{matches.length ? 'Choose a patient' : 'No patients found'}</option>
              {matches.map(item => <option key={item.id} value={item.id}>{item.name} · {item.reference}</option>)}
            </select>
          </label>
        </> : <p>{action === 'cancel' ? 'This will release the slot for another booking.' : 'This will mark the patient as arrived.'} Patient: {slot.appointment?.patientName}.</p>}
        {mutation.isError && <p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-900">The change could not be confirmed. Try again or close and refresh the schedule.</p>}
        <DialogFooter className="gap-2">
          <Button variant="outline" type="button" disabled={mutation.isPending} onClick={close}>Keep schedule</Button>
          <Button type="submit" variant={action === 'cancel' ? 'destructive' : 'default'}
            className={action === 'cancel' ? 'min-h-11' : actionButton}
            disabled={mutation.isPending || (action === 'book' && !patient)}>
            {mutation.isPending ? 'Saving…' : verb[action]}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  </Dialog>;
}
