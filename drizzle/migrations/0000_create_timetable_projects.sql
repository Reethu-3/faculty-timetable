CREATE TABLE public.timetable_projects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid(),
  name text NOT NULL,
  department text NOT NULL DEFAULT '',
  data jsonb NOT NULL DEFAULT '{}'::jsonb,
  result jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX timetable_projects_user_updated_idx ON public.timetable_projects (user_id, updated_at DESC);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.timetable_projects TO authenticated;
GRANT ALL ON public.timetable_projects TO service_role;
ALTER TABLE public.timetable_projects ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Owners read their timetable projects" ON public.timetable_projects FOR SELECT TO authenticated USING (user_id = (select auth.uid()));
CREATE POLICY "Owners create their timetable projects" ON public.timetable_projects FOR INSERT TO authenticated WITH CHECK (user_id = (select auth.uid()));
CREATE POLICY "Owners update their timetable projects" ON public.timetable_projects FOR UPDATE TO authenticated USING (user_id = (select auth.uid())) WITH CHECK (user_id = (select auth.uid()));
CREATE POLICY "Owners delete their timetable projects" ON public.timetable_projects FOR DELETE TO authenticated USING (user_id = (select auth.uid()));

CREATE OR REPLACE FUNCTION public.set_updated_at() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END; $$;
CREATE TRIGGER timetable_projects_set_updated_at BEFORE UPDATE ON public.timetable_projects FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();