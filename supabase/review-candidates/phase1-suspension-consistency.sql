-- Forward LOCAL candidate. A legacy suspension must not be overridden by a
-- newer approved application in directory, learning, payout or care access.
BEGIN;
CREATE FUNCTION ayuzee_identity.professional_suspended(p_user uuid) RETURNS boolean LANGUAGE sql VOLATILE SECURITY DEFINER SET search_path='' AS $$
 SELECT EXISTS(SELECT 1 FROM public.doctors WHERE user_id=p_user AND is_suspended IS TRUE)
 OR EXISTS(SELECT 1 FROM ayuzee_identity.applications WHERE user_id=p_user AND category='doctor' AND status='suspended')
$$;
REVOKE ALL ON FUNCTION ayuzee_identity.professional_suspended(uuid) FROM PUBLIC,anon,authenticated,service_role;
CREATE OR REPLACE FUNCTION ayuzee_authority.credential_valid(p_user uuid,p_role text) RETURNS boolean LANGUAGE sql VOLATILE SECURITY DEFINER SET search_path='' AS $$
 SELECT CASE
 WHEN p_role NOT IN('branch_doctor','franchise_doctor','camp_doctor','therapist','pharmacist','lab_tech','nurse') THEN true
 WHEN p_role IN('branch_doctor','franchise_doctor','camp_doctor') AND ayuzee_identity.professional_suspended(p_user) THEN false
 WHEN EXISTS(SELECT 1 FROM ayuzee_identity.applications a WHERE a.user_id=p_user AND a.category=CASE WHEN p_role IN('branch_doctor','franchise_doctor','camp_doctor') THEN 'doctor' ELSE p_role END AND a.status<>'approved') THEN false
 ELSE EXISTS(SELECT 1 FROM ayuzee_identity.applications a JOIN public.user_roles r ON r.user_id=a.user_id AND r.role::text=a.category WHERE a.user_id=p_user AND a.status='approved' AND a.category=CASE WHEN p_role IN('branch_doctor','franchise_doctor','camp_doctor') THEN 'doctor' ELSE p_role END)
 OR EXISTS(SELECT 1 FROM ayuzee_authority.credential_checks c WHERE c.user_id=p_user AND c.role=p_role AND c.verified AND c.expires_at>clock_timestamp())
 OR(p_role IN('branch_doctor','franchise_doctor','camp_doctor') AND EXISTS(SELECT 1 FROM public.doctors d JOIN public.user_roles r ON r.user_id=d.user_id AND r.role::text='doctor' WHERE d.user_id=p_user AND d.is_approved IS TRUE AND d.is_suspended IS NOT TRUE)) END
$$;
CREATE OR REPLACE FUNCTION ayuzee_identity.public_doctors() RETURNS TABLE(id uuid,full_name text,specialization text,category text,city text,clinic_name text,experience_years integer,consultation_fee numeric,rating numeric,total_reviews integer,video_available boolean,in_clinic_available boolean,languages text[],is_verified boolean,is_approved boolean,public_profile boolean) LANGUAGE sql VOLATILE SECURITY DEFINER SET search_path='' AS $$
 SELECT p.id,p.full_name,NULLIF(p.specialization,''),NULLIF(p.category,''),NULLIF(p.city,''),NULLIF(p.clinic_name,''),p.experience_years,p.fee_paise::numeric/100,NULL::numeric,0,p.video_available,p.in_clinic_available,p.languages,true,true,true
 FROM ayuzee_identity.profiles p JOIN ayuzee_identity.applications a ON a.user_id=p.user_id AND a.category='doctor' AND a.status='approved'
 JOIN auth.users u ON u.id=p.user_id AND u.deleted_at IS NULL AND u.email_confirmed_at IS NOT NULL
 WHERE p.public_opt_in AND EXISTS(SELECT 1 FROM public.user_roles r WHERE r.user_id=p.user_id AND r.role::text='doctor') AND NOT ayuzee_identity.professional_suspended(p.user_id)
$$;
COMMIT;
