CREATE TABLE public.households (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL DEFAULT 'Naše domácnost',
  settings jsonb NOT NULL DEFAULT '{}'::jsonb,
  invite_code text NOT NULL UNIQUE DEFAULT upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8)),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.household_members (
  household_id uuid NOT NULL REFERENCES public.households(id) ON DELETE CASCADE,
  user_id uuid NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (household_id, user_id)
);

CREATE TABLE public.plans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  household_id uuid NOT NULL REFERENCES public.households(id) ON DELETE CASCADE,
  start date NOT NULL,
  plan jsonb NOT NULL,
  have jsonb NOT NULL DEFAULT '{}'::jsonb,
  bought jsonb NOT NULL DEFAULT '{}'::jsonb,
  spent numeric,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX plans_household_created_idx ON public.plans (household_id, created_at DESC);

CREATE TABLE public.diary (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  plan_id uuid NOT NULL REFERENCES public.plans(id) ON DELETE CASCADE,
  day int NOT NULL CHECK (day BETWEEN 0 AND 6),
  slot text NOT NULL,
  status text CHECK (status IN ('ate', 'skipped')),
  water int NOT NULL DEFAULT 0,
  extra_kcal int NOT NULL DEFAULT 0,
  UNIQUE (plan_id, day, slot)
);

CREATE TABLE public.deals (
  id text PRIMARY KEY,
  store text NOT NULL,
  item text NOT NULL,
  name text NOT NULL,
  pack numeric NOT NULL,
  price numeric NOT NULL,
  "from" date NOT NULL,
  "to" date NOT NULL,
  note text,
  src text
);
CREATE INDEX deals_to_idx ON public.deals ("to");

GRANT SELECT, UPDATE ON public.households TO authenticated;
GRANT SELECT ON public.household_members TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.plans, public.diary TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.deals TO authenticated;
GRANT ALL ON public.households, public.household_members, public.plans, public.diary, public.deals TO service_role;

ALTER TABLE public.households ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.household_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.diary ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.deals ENABLE ROW LEVEL SECURITY;

CREATE FUNCTION public.user_household_ids()
RETURNS SETOF uuid
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT household_id FROM public.household_members WHERE user_id = auth.uid()
$$;
REVOKE EXECUTE ON FUNCTION public.user_household_ids() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.user_household_ids() TO authenticated, service_role;

CREATE FUNCTION public.create_household(_name text DEFAULT 'Naše domácnost')
RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _uid uuid := auth.uid();
  _id uuid;
BEGIN
  IF _uid IS NULL THEN RAISE EXCEPTION 'not_signed_in'; END IF;
  IF EXISTS (SELECT 1 FROM public.household_members WHERE user_id = _uid) THEN
    RAISE EXCEPTION 'already_in_household';
  END IF;
  INSERT INTO public.households (name)
    VALUES (COALESCE(NULLIF(trim(_name), ''), 'Naše domácnost'))
    RETURNING id INTO _id;
  INSERT INTO public.household_members (household_id, user_id) VALUES (_id, _uid);
  RETURN _id;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.create_household(text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.create_household(text) TO authenticated, service_role;

CREATE FUNCTION public.join_household(_code text)
RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _uid uuid := auth.uid();
  _id uuid;
BEGIN
  IF _uid IS NULL THEN RAISE EXCEPTION 'not_signed_in'; END IF;
  IF EXISTS (SELECT 1 FROM public.household_members WHERE user_id = _uid) THEN
    RAISE EXCEPTION 'already_in_household';
  END IF;
  SELECT id INTO _id FROM public.households WHERE invite_code = upper(trim(_code));
  IF _id IS NULL THEN RAISE EXCEPTION 'invalid_code'; END IF;
  INSERT INTO public.household_members (household_id, user_id) VALUES (_id, _uid);
  RETURN _id;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.join_household(text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.join_household(text) TO authenticated, service_role;

CREATE POLICY "Members read their household" ON public.households
  FOR SELECT TO authenticated USING (id IN (SELECT public.user_household_ids()));
CREATE POLICY "Members update their household" ON public.households
  FOR UPDATE TO authenticated
  USING (id IN (SELECT public.user_household_ids()))
  WITH CHECK (id IN (SELECT public.user_household_ids()));

CREATE POLICY "Members read household members" ON public.household_members
  FOR SELECT TO authenticated USING (household_id IN (SELECT public.user_household_ids()));

CREATE POLICY "Members read plans" ON public.plans
  FOR SELECT TO authenticated USING (household_id IN (SELECT public.user_household_ids()));
CREATE POLICY "Members add plans" ON public.plans
  FOR INSERT TO authenticated WITH CHECK (household_id IN (SELECT public.user_household_ids()));
CREATE POLICY "Members update plans" ON public.plans
  FOR UPDATE TO authenticated
  USING (household_id IN (SELECT public.user_household_ids()))
  WITH CHECK (household_id IN (SELECT public.user_household_ids()));
CREATE POLICY "Members delete plans" ON public.plans
  FOR DELETE TO authenticated USING (household_id IN (SELECT public.user_household_ids()));

CREATE POLICY "Members read diary" ON public.diary
  FOR SELECT TO authenticated
  USING (plan_id IN (SELECT id FROM public.plans WHERE household_id IN (SELECT public.user_household_ids())));
CREATE POLICY "Members add diary" ON public.diary
  FOR INSERT TO authenticated
  WITH CHECK (plan_id IN (SELECT id FROM public.plans WHERE household_id IN (SELECT public.user_household_ids())));
CREATE POLICY "Members update diary" ON public.diary
  FOR UPDATE TO authenticated
  USING (plan_id IN (SELECT id FROM public.plans WHERE household_id IN (SELECT public.user_household_ids())))
  WITH CHECK (plan_id IN (SELECT id FROM public.plans WHERE household_id IN (SELECT public.user_household_ids())));
CREATE POLICY "Members delete diary" ON public.diary
  FOR DELETE TO authenticated
  USING (plan_id IN (SELECT id FROM public.plans WHERE household_id IN (SELECT public.user_household_ids())));

CREATE POLICY "Signed-in users read deals" ON public.deals
  FOR SELECT TO authenticated USING (true);
CREATE POLICY "Signed-in users add deals" ON public.deals
  FOR INSERT TO authenticated WITH CHECK (true);
CREATE POLICY "Signed-in users update deals" ON public.deals
  FOR UPDATE TO authenticated USING (true) WITH CHECK (true);

ALTER PUBLICATION supabase_realtime ADD TABLE public.plans;