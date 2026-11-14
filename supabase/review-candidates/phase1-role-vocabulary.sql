-- LOCAL forward preparation. Preserve legacy labels and grants; never remove enum values.
BEGIN;
DO $$DECLARE label text;BEGIN
 IF to_regtype('public.app_role') IS NULL THEN RAISE EXCEPTION 'Inspected account role enum required';END IF;
 FOREACH label IN ARRAY ARRAY['product_admin','blog_admin','orders_admin','ayush_admin'] LOOP
  EXECUTE format('ALTER TYPE public.app_role ADD VALUE IF NOT EXISTS %L',label);
 END LOOP;
END $$;
COMMIT;
