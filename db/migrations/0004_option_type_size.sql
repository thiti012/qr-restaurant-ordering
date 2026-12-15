-- 0004_option_type_size.sql
-- Allow 'size' as a first-class option_type in menu_options (e.g. ธรรมดา / พิเศษ)

DO $$
DECLARE
  con RECORD;
BEGIN
  FOR con IN
    SELECT c.conname
    FROM pg_constraint c
    JOIN pg_class t ON t.oid = c.conrelid
    JOIN pg_namespace n ON n.oid = t.relnamespace
    WHERE n.nspname = 'public'
      AND t.relname = 'menu_options'
      AND c.contype = 'c'
      AND pg_get_constraintdef(c.oid) LIKE '%option_type%'
  LOOP
    EXECUTE format('ALTER TABLE public.menu_options DROP CONSTRAINT IF EXISTS %I', con.conname);
  END LOOP;
END $$;

ALTER TABLE public.menu_options
  ADD CONSTRAINT chk_menu_options_type
  CHECK (option_type IN ('size', 'protein', 'spice', 'addon', 'custom'));
