import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { PGlite } from '@electric-sql/pglite';
import { programActor, programFixture } from '../tests/database/program-fixture.mjs';
import { id } from '../tests/database/scoped-fixture.mjs';

test('HMS reception enforces staff scope and records one effect for each appointment action', async () => {
  const db = new PGlite();
  const command = async (user, role, membership, action, slot, data = {}) => programActor(db, user, role, async () => {
    const { rows } = await db.query('SELECT public.hms_appointment_command($1,$2,$3,$4) AS result',
      [action, id(membership), id(slot), JSON.stringify(data)]);
    return rows[0].result;
  });
  const reception = (action, slot, data) => command(9, 'authenticated', 810, action, slot, data);
  const booking = { patient_id: id(820), request_id: id(830) };
  const checkCode = code => error => error.code === code;

  try {
    await programFixture(db);
    await db.exec(await readFile(new URL('../supabase/review-candidates/phase5-hms-appointments.sql', import.meta.url), 'utf8'));
    await db.exec(`
      INSERT INTO ayuzee_authority.organizations (id) VALUES ('${id(201)}'), ('${id(202)}');
      INSERT INTO ayuzee_authority.branches (id, organization_id)
      VALUES ('${id(101)}', '${id(201)}'), ('${id(102)}', '${id(201)}'), ('${id(103)}', '${id(202)}');
      INSERT INTO ayuzee_authority.memberships (id,user_id,organization_id,branch_id,role,modules,status,expires_at)
      VALUES
        ('${id(810)}','${id(9)}','${id(201)}','${id(101)}','receptionist',ARRAY['schedule'],'active',now()+interval '1 day'),
        ('${id(811)}','${id(4)}','${id(201)}','${id(101)}','branch_doctor',ARRAY['schedule'],'active',now()+interval '1 day'),
        ('${id(812)}','${id(7)}','${id(201)}','${id(101)}','receptionist',ARRAY['schedule'],'active',now()+interval '1 day');
      INSERT INTO ayuzee_authority.resources (id,organization_id,branch_id,module)
      VALUES
        ('${id(820)}','${id(201)}','${id(101)}','registration'),
        ('${id(821)}','${id(201)}','${id(102)}','registration'),
        ('${id(822)}','${id(201)}','${id(101)}','schedule'),
        ('${id(823)}','${id(202)}','${id(103)}','schedule'),
        ('${id(824)}','${id(201)}','${id(101)}','schedule');
      INSERT INTO ayuzee_scheduling.slots (id, practitioner_id, starts_at) VALUES
        ('${id(822)}','${id(4)}',date_trunc('hour',now())+interval '1 day'),
        ('${id(823)}','${id(4)}',date_trunc('hour',now())+interval '25 hours'),
        ('${id(824)}','${id(4)}',date_trunc('hour',now())+interval '26 hours');
    `);

    await assert.rejects(command(null, 'anon', 810, 'status', 822), checkCode('42501'));
    await assert.rejects(command(1, 'authenticated', 810, 'status', 822), checkCode('42501'));
    await assert.rejects(command(4, 'authenticated', 811, 'status', 822), checkCode('42501'));
    await assert.rejects(reception('status', 823), checkCode('42501'));
    await assert.rejects(reception('book', 822, { ...booking, patient_id: id(821) }), checkCode('42501'));
    await assert.rejects(programActor(db, 9, 'authenticated', () =>
      db.query('SELECT * FROM ayuzee_scheduling.appointments')), checkCode('42501'));

    assert.equal((await reception('status', 822)).status, 'available');
    const first = await reception('book', 822, booking);
    assert.equal(first.status, 'booked');
    assert.deepEqual(await reception('book', 822, booking), first);
    await assert.rejects(reception('book', 824, booking), checkCode('22023'));
    await assert.rejects(command(7, 'authenticated', 812, 'book', 822, booking), checkCode('23505'));
    assert.deepEqual(Object.keys(await reception('status', 822)).sort(), ['appointment_id', 'starts_at', 'status']);

    const ref = { appointment_id: first.appointment_id };
    await assert.rejects(reception('cancel', 824, ref), checkCode('42501'));
    const cancelled = await reception('cancel', 822, ref);
    assert.equal(cancelled.status, 'cancelled');
    assert.deepEqual(await reception('cancel', 822, ref), cancelled);
    assert.deepEqual(await reception('book', 822, booking), cancelled);

    const second = await reception('book', 822, { ...booking, request_id: id(831) });
    const secondRef = { appointment_id: second.appointment_id };
    const checkedIn = await reception('check_in', 822, secondRef);
    assert.equal(checkedIn.status, 'checked_in');
    assert.deepEqual(await reception('check_in', 822, secondRef), checkedIn);
    await assert.rejects(reception('cancel', 822, secondRef), checkCode('22023'));

    await db.query('UPDATE ayuzee_authority.memberships SET expires_at = now() WHERE id = $1', [id(810)]);
    await assert.rejects(reception('status', 822), checkCode('42501'));
    await db.query('DELETE FROM auth.sessions WHERE user_id = $1', [id(7)]);
    await assert.rejects(command(7, 'authenticated', 812, 'status', 822), checkCode('42501'));
    const { rows } = await db.query('SELECT event, count(*)::int AS count FROM ayuzee_scheduling.events GROUP BY event ORDER BY event');
    assert.deepEqual(rows, [{ event: 'booked', count: 2 }, { event: 'cancelled', count: 1 }, { event: 'checked_in', count: 1 }]);
  } finally {
    await db.close();
  }
});
