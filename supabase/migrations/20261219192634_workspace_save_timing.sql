-- Let administrators choose the default cloud-save cadence while allowing users to override it.
ALTER TABLE public.system_settings
  ADD COLUMN IF NOT EXISTS workspace_save_default text NOT NULL DEFAULT 'immediate';

ALTER TABLE public.system_settings
  DROP CONSTRAINT IF EXISTS system_settings_workspace_save_default_check;

ALTER TABLE public.system_settings
  ADD CONSTRAINT system_settings_workspace_save_default_check
  CHECK (workspace_save_default IN ('immediate', '1m', '5m', '15m', 'manual'));
