import type { ReceptionSlot, ReceptionSource } from '@/features/hms/ReceptionSchedule';

export const receptionBranches = [
  { id: 'chennai', name: 'Chennai Clinic' },
  { id: 'coimbatore', name: 'Coimbatore Clinic' },
] as const;

const patientLists = {
  chennai: [
    { id: 'ch-01', name: 'Meera Anand', reference: 'CH-0182' },
    { id: 'ch-02', name: 'Ravi Kumar', reference: 'CH-0249' },
    { id: 'ch-03', name: 'Dev Patel', reference: 'CH-0316' },
  ],
  coimbatore: [{ id: 'cb-01', name: 'Anu Priya', reference: 'CB-0108' }],
};

export function createReceptionReviewSource(): ReceptionSource {
  const schedules = new Map<string, ReceptionSlot[]>();
  const requests = new Map<string, { slot: string; patient: string }>();
  const localDays = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', dateStyle: 'short' });
  const sampleDay = localDays.format(new Date());

  return {
    async list(branch, day, signal) {
      signal.throwIfAborted();
      const patients = patientLists[branch as keyof typeof patientLists];
      if (!patients) throw new Error('Branch unavailable');
      const key = `${branch}/${day}`;
      if (!schedules.has(key)) {
        const practitioners = branch === 'chennai'
          ? ['Dr. Priya Raman', 'Dr. Arjun Rao', 'Dr. Priya Raman', 'Dr. Leela Suresh']
          : ['Dr. Sana Iyer', 'Dr. Sana Iyer'];
        const times = ['09:30', '10:00', '10:30', '11:00'];
        schedules.set(key, day === sampleDay ? practitioners.map((practitioner, index) => {
          const patient = index > 0 && index < 3 ? patients[(index - 1) % patients.length] : null;
          const id = `${key}/${index}`;
          return {
            id, practitioner, startsAt: `${day}T${times[index]}:00+05:30`,
            status: !patient ? 'available' : index === 1 ? 'booked' : 'checked_in',
            appointment: patient ? { id: 'sample-' + id, patientName: patient.name } : null,
          };
        }) : []);
      }
      return { slots: schedules.get(key)!.map(slot => ({ ...slot })), patients };
    },
    async change(branch, id, command) {
      const slots = schedules.get(id.slice(0, id.lastIndexOf('/')));
      const slot = id.startsWith(branch + '/') && slots?.find(candidate => candidate.id === id);
      if (!slot) throw new Error('Slot unavailable');
      if (command.action === 'book') {
        const previous = requests.get(command.requestId);
        if (previous?.slot === id && previous.patient === command.patientId) return;
        const patient = patientLists[branch as keyof typeof patientLists]?.find(item => item.id === command.patientId);
        if (previous || !patient || slot.status !== 'available') throw new Error('Booking unavailable');
        slot.appointment = { id: crypto.randomUUID(), patientName: patient.name };
        slot.status = 'booked';
        requests.set(command.requestId, { slot: id, patient: command.patientId });
        return;
      }
      if (slot.appointment?.id !== command.appointmentId || slot.status !== 'booked') throw new Error('Appointment unavailable');
      slot.status = command.action === 'check_in' ? 'checked_in' : 'available';
      if (command.action === 'cancel') slot.appointment = null;
    },
  };
}
