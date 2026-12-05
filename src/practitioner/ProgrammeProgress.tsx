import { Check } from 'lucide-react';
import type { Programme } from './types';
import './practitioner.css';

export function ProgrammeProgress({ programme, compact = false }: { programme: Programme; compact?: boolean }) {
  const completed = programme.completed;
  const total = programme.total;
  return <div className={compact ? 'programme-progress compact-progress' : 'programme-progress'}>
    <div className="programme-progress-top">
      <progress aria-label={`Progress for ${programme.title}`} value={completed} max={total} />
      <strong>{completed}/{total}<span className="visually-hidden"> sessions completed</span></strong>
    </div>
    {!compact && <>
      <p>{completed} of {total} sessions completed</p>
      <ol className="programme-steps" aria-label="Session progress">
        {Array.from({ length: total }, (_, index) => {
          const session = programme.sessions.find(item => item.number === index + 1);
          return <li key={index} data-complete={session?.status === 'completed'}
            aria-label={`Session ${index + 1}: ${session?.status.replaceAll('_', ' ') ?? 'not scheduled'}`}>
            {session?.status === 'completed' ? <Check size={15} aria-hidden="true" /> : index + 1}
          </li>;
        })}
      </ol>
    </>}
  </div>;
}
