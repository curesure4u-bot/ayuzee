const localDateTime = new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata' });
const localClock = new Intl.DateTimeFormat('en-IN', { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' });

export function visitDate(value: string) {
  return localDateTime.format(new Date(value));
}

export function visitTime(value: string) {
  return localClock.format(new Date(value));
}

export function displayStatus(value: string) {
  const text = value.replaceAll('_', ' ');
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function workspaceName(role: 'doctor' | 'therapist') {
  return role === 'doctor' ? 'Doctor' : 'Therapist';
}

export function clinicalPath(role: 'doctor' | 'therapist', id: string) {
  const section = role === 'doctor' ? 'consultations' : 'sessions';
  return `/workspace/${role}/${section}/${encodeURIComponent(id)}`;
}

export function money(amount: number, currency: string) {
  const display = new Intl.NumberFormat('en-IN', { style: 'currency', currency });
  return display.format(amount / 10 ** (display.resolvedOptions().maximumFractionDigits ?? 2));
}
