CREATE FUNCTION public.current_household_id()
RETURNS uuid
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT household_id FROM public.household_members WHERE user_id = auth.uid() LIMIT 1
$$;
REVOKE EXECUTE ON FUNCTION public.current_household_id() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.current_household_id() TO authenticated, service_role;

ALTER TABLE public.deals
  ADD COLUMN household_id uuid NOT NULL DEFAULT public.current_household_id()
  REFERENCES public.households(id) ON DELETE CASCADE;
CREATE INDEX deals_household_id_idx ON public.deals (household_id);

DROP POLICY "Signed-in users read deals" ON public.deals;
DROP POLICY "Signed-in users add deals" ON public.deals;
DROP POLICY "Signed-in users update deals" ON public.deals;

CREATE POLICY "Household members read deals" ON public.deals
  FOR SELECT TO authenticated
  USING ((select auth.uid()) IN (SELECT user_id FROM public.household_members));

CREATE POLICY "Members add deals for their household" ON public.deals
  FOR INSERT TO authenticated
  WITH CHECK (household_id IN (SELECT public.user_household_ids()));

CREATE POLICY "Members update their household deals" ON public.deals
  FOR UPDATE TO authenticated
  USING (household_id IN (SELECT public.user_household_ids()))
  WITH CHECK (household_id IN (SELECT public.user_household_ids()));