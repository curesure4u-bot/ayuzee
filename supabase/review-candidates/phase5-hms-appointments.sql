-- Local review candidate. Apply after the effective scoped authority and suspension candidates.
BEGIN;

CREATE SCHEMA ayuzee_scheduling;
REVOKE ALL ON SCHEMA ayuzee_scheduling FROM PUBLIC, anon, authenticated, service_role;

CREATE TABLE ayuzee_scheduling.slots (
  id uuid PRIMARY KEY REFERENCES ayuzee_authority.resources(id),
  practitioner_id uuid NOT NULL REFERENCES auth.users(id),
  starts_at timestamptz NOT NULL CHECK (isfinite(starts_at) AND mod(extract(epoch FROM starts_at), 1800) = 0),
  UNIQUE (practitioner_id, starts_at)
);

CREATE TABLE ayuzee_scheduling.appointments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slot_id uuid NOT NULL REFERENCES ayuzee_scheduling.slots(id),
  patient_id uuid NOT NULL REFERENCES ayuzee_authority.resources(id),
  booked_by uuid NOT NULL,
  request_id uuid NOT NULL,
  status text NOT NULL DEFAULT 'booked' CHECK (status IN ('booked', 'checked_in', 'cancelled')),
  UNIQUE (booked_by, request_id)
);

CREATE UNIQUE INDEX scheduling_one_active_booking
  ON ayuzee_scheduling.appointments (slot_id) WHERE status <> 'cancelled';

CREATE TABLE ayuzee_scheduling.events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  appointment_id uuid NOT NULL REFERENCES ayuzee_scheduling.appointments(id),
  membership_id uuid NOT NULL,
  actor_id uuid NOT NULL,
  event text NOT NULL CHECK (event IN ('booked', 'checked_in', 'cancelled')),
  recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  UNIQUE (appointment_id, event)
);

ALTER TABLE ayuzee_scheduling.slots ENABLE ROW LEVEL SECURITY;
ALTER TABLE ayuzee_scheduling.appointments ENABLE ROW LEVEL SECURITY;
ALTER TABLE ayuzee_scheduling.events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON ALL TABLES IN SCHEMA ayuzee_scheduling FROM PUBLIC, anon, authenticated, service_role;

CREATE FUNCTION ayuzee_scheduling.appointment_command(
  p_action text, p_membership uuid, p_slot uuid, p_data jsonb
) RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_appointment ayuzee_scheduling.appointments%ROWTYPE;
  v_slot ayuzee_scheduling.slots%ROWTYPE;
  v_request uuid;
  v_patient uuid;
  v_status text;
BEGIN
  IF p_action IS NULL OR p_action NOT IN ('status', 'book', 'check_in', 'cancel')
    OR p_membership IS NULL OR p_slot IS NULL
    OR jsonb_typeof(p_data) IS DISTINCT FROM 'object' OR pg_column_size(p_data) > 500 THEN
    RAISE EXCEPTION 'Invalid appointment request' USING ERRCODE = '22023';
  END IF;

  -- This assertion locks and rechecks the current membership and its scope.
  -- A slot's authority resource serializes operations on the same slot.
  PERFORM ayuzee_authority.assert_operation(
    p_membership, p_slot, CASE WHEN p_action = 'status' THEN 'read' ELSE 'write' END
  );

  IF NOT EXISTS (SELECT 1 FROM ayuzee_authority.memberships
    WHERE id = p_membership AND role = 'receptionist') THEN
    RAISE EXCEPTION 'Reception assignment required' USING ERRCODE = '42501';
  END IF;

  SELECT s.* INTO v_slot
  FROM ayuzee_scheduling.slots s
  JOIN ayuzee_authority.resources r ON r.id = s.id
  WHERE s.id = p_slot AND r.module = 'schedule'
  FOR SHARE OF s;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Appointment slot unavailable' USING ERRCODE = '42501';
  END IF;

  IF p_action = 'status' THEN
    IF p_data <> '{}'::jsonb THEN
      RAISE EXCEPTION 'Invalid appointment request' USING ERRCODE = '22023';
    END IF;
    SELECT * INTO v_appointment FROM ayuzee_scheduling.appointments
    WHERE slot_id = p_slot AND status <> 'cancelled';
    RETURN jsonb_build_object('starts_at', v_slot.starts_at, 'appointment_id', v_appointment.id,
      'status', COALESCE(v_appointment.status, 'available'));
  END IF;

  IF p_action = 'book' THEN
    IF p_data - ARRAY['patient_id', 'request_id'] <> '{}'::jsonb THEN
      RAISE EXCEPTION 'Invalid appointment request' USING ERRCODE = '22023';
    END IF;
    v_request := (p_data->>'request_id')::uuid;
    v_patient := (p_data->>'patient_id')::uuid;
    IF v_request IS NULL OR v_patient IS NULL THEN
      RAISE EXCEPTION 'Invalid appointment request' USING ERRCODE = '22023';
    END IF;

    -- Resolve the patient against the authoritative organization and branch.
    PERFORM 1 FROM ayuzee_authority.resources patient
    JOIN ayuzee_authority.resources slot
      ON slot.organization_id = patient.organization_id AND slot.branch_id = patient.branch_id
    WHERE patient.id = v_patient AND slot.id = p_slot AND patient.active AND patient.module = 'registration'
    FOR SHARE OF patient;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Patient unavailable' USING ERRCODE = '42501';
    END IF;

    SELECT * INTO v_appointment FROM ayuzee_scheduling.appointments
    WHERE booked_by = auth.uid() AND request_id = v_request;

    IF v_appointment.id IS NULL THEN
      IF v_slot.starts_at <= clock_timestamp() THEN
        RAISE EXCEPTION 'Appointment slot has passed' USING ERRCODE = '22023';
      END IF;
      IF EXISTS (SELECT 1 FROM ayuzee_scheduling.appointments WHERE slot_id = p_slot AND status <> 'cancelled') THEN
        RAISE EXCEPTION 'Appointment slot already reserved' USING ERRCODE = '23505';
      END IF;

      INSERT INTO ayuzee_scheduling.appointments (slot_id, patient_id, booked_by, request_id)
      VALUES (p_slot, v_patient, auth.uid(), v_request)
      ON CONFLICT (booked_by, request_id) DO NOTHING
      RETURNING * INTO v_appointment;

      IF FOUND THEN
        INSERT INTO ayuzee_scheduling.events (appointment_id, membership_id, actor_id, event)
        VALUES (v_appointment.id, p_membership, auth.uid(), 'booked');
      ELSE
        SELECT * INTO STRICT v_appointment FROM ayuzee_scheduling.appointments
        WHERE booked_by = auth.uid() AND request_id = v_request;
      END IF;
    END IF;

    IF v_appointment.slot_id <> p_slot OR v_appointment.patient_id <> v_patient THEN
      RAISE EXCEPTION 'Request already used for another appointment' USING ERRCODE = '22023';
    END IF;
  ELSE
    IF p_data - 'appointment_id' <> '{}'::jsonb THEN
      RAISE EXCEPTION 'Invalid appointment request' USING ERRCODE = '22023';
    END IF;
    SELECT * INTO v_appointment FROM ayuzee_scheduling.appointments
    WHERE id = (p_data->>'appointment_id')::uuid AND slot_id = p_slot FOR UPDATE;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Appointment unavailable' USING ERRCODE = '42501';
    END IF;

    v_status := CASE WHEN p_action = 'check_in' THEN 'checked_in' ELSE 'cancelled' END;
    IF v_appointment.status <> v_status THEN
      IF v_appointment.status <> 'booked' THEN
        RAISE EXCEPTION 'Appointment status cannot be changed' USING ERRCODE = '22023';
      END IF;
      UPDATE ayuzee_scheduling.appointments SET status = v_status
      WHERE id = v_appointment.id RETURNING * INTO v_appointment;
      INSERT INTO ayuzee_scheduling.events (appointment_id, membership_id, actor_id, event)
      VALUES (v_appointment.id, p_membership, auth.uid(), v_status);
    END IF;
  END IF;
  RETURN jsonb_build_object('appointment_id', v_appointment.id, 'status', v_appointment.status);
END;
$$;

REVOKE ALL ON FUNCTION ayuzee_scheduling.appointment_command(text, uuid, uuid, jsonb)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT USAGE ON SCHEMA ayuzee_scheduling TO authenticated;
GRANT EXECUTE ON FUNCTION ayuzee_scheduling.appointment_command(text, uuid, uuid, jsonb) TO authenticated;

CREATE FUNCTION public.hms_appointment_command(
  p_action text, p_membership uuid, p_slot uuid, p_data jsonb
) RETURNS jsonb
LANGUAGE sql SECURITY INVOKER SET search_path = ''
AS $$
  SELECT ayuzee_scheduling.appointment_command(p_action, p_membership, p_slot, p_data)
$$;

REVOKE ALL ON FUNCTION public.hms_appointment_command(text, uuid, uuid, jsonb)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.hms_appointment_command(text, uuid, uuid, jsonb) TO authenticated;

COMMIT;
