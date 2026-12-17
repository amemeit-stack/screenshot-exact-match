CREATE OR REPLACE FUNCTION public.join_household(_code text)
RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _uid uuid := auth.uid();
  _new uuid;
  _old uuid;
BEGIN
  IF _uid IS NULL THEN RAISE EXCEPTION 'not_signed_in'; END IF;
  SELECT id INTO _new FROM public.households WHERE invite_code = upper(trim(_code));
  IF _new IS NULL THEN RAISE EXCEPTION 'invalid_code'; END IF;
  SELECT household_id INTO _old FROM public.household_members WHERE user_id = _uid;
  IF _old = _new THEN RETURN _new; END IF;
  IF _old IS NOT NULL THEN
    PERFORM 1 FROM public.households WHERE id = _old FOR UPDATE;
    DELETE FROM public.household_members WHERE user_id = _uid AND household_id = _old;
    IF NOT EXISTS (SELECT 1 FROM public.household_members WHERE household_id = _old) THEN
      -- akce z letáků zůstanou, jen přejdou pod novou domácnost
      UPDATE public.deals SET household_id = _new WHERE household_id = _old;
      -- plány a deník se smažou spolu s domácností (ON DELETE CASCADE)
      DELETE FROM public.households WHERE id = _old;
    END IF;
  END IF;
  INSERT INTO public.household_members (household_id, user_id) VALUES (_new, _uid);
  RETURN _new;
END;
$$;

CREATE FUNCTION public.leave_household()
RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _uid uuid := auth.uid();
  _new uuid;
  _old uuid;
BEGIN
  IF _uid IS NULL THEN RAISE EXCEPTION 'not_signed_in'; END IF;
  SELECT household_id INTO _old FROM public.household_members WHERE user_id = _uid;
  IF _old IS NULL THEN RAISE EXCEPTION 'no_household'; END IF;
  PERFORM 1 FROM public.households WHERE id = _old FOR UPDATE;
  INSERT INTO public.households DEFAULT VALUES RETURNING id INTO _new;
  DELETE FROM public.household_members WHERE user_id = _uid AND household_id = _old;
  IF NOT EXISTS (SELECT 1 FROM public.household_members WHERE household_id = _old) THEN
    UPDATE public.deals SET household_id = _new WHERE household_id = _old;
    DELETE FROM public.households WHERE id = _old;
  END IF;
  INSERT INTO public.household_members (household_id, user_id) VALUES (_new, _uid);
  RETURN _new;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.leave_household() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.leave_household() TO authenticated, service_role;

CREATE POLICY "Members update synced deals" ON public.deals
  FOR UPDATE TO authenticated
  USING ((src = 'sync' OR src LIKE 'http%') AND (SELECT public.current_household_id()) IS NOT NULL)
  WITH CHECK ((src = 'sync' OR src LIKE 'http%') AND (SELECT public.current_household_id()) IS NOT NULL);