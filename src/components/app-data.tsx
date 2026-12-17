import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";

import { supabase } from "@/integrations/supabase/client";
import { normalizeSettings, rollShopDate, type AppSettings } from "@/lib/app-settings";
import { toDeal, type DealRow } from "@/lib/deals";
import { generatePlan, iso, type Deal, type Plan } from "@/lib/planner";
import { asJson, dealsQuery, householdQuery, plansQuery, type Household, type JsonValue, type PlanRow } from "@/lib/queries";
import { syncDeals } from "@/lib/sync-deals.functions";

type PlanPatch = Partial<Pick<PlanRow, "plan" | "have" | "bought" | "spent">>;

interface AppData {
  user: { id: string; email: string };
  household: Household;
  settings: AppSettings;
  dealRows: DealRow[];
  deals: Deal[];
  plans: PlanRow[];
  current: PlanRow | null;
  today: string;
  saveSettings: (s: AppSettings) => Promise<void>;
  patchPlan: (id: string, patch: PlanPatch) => Promise<void>;
  addPlan: (plan: Plan, have: Record<string, boolean>) => Promise<void>;
}

const Ctx = createContext<AppData | null>(null);

export function useApp(): AppData {
  const v = useContext(Ctx);
  if (!v) throw new Error("useApp must be used inside AppDataProvider");
  return v;
}

const SIX_HOURS = 6 * 60 * 60 * 1000;

export function AppDataProvider({
  user,
  household,
  children,
}: {
  user: { id: string; email: string };
  household: Household;
  children: ReactNode;
}) {
  const qc = useQueryClient();
  const today = iso(new Date());
  const { data: plans } = useSuspenseQuery(plansQuery(household.id));
  const { data: dealRows } = useSuspenseQuery(dealsQuery());
  const settings = useMemo(() => normalizeSettings(household.settings, today), [household.settings, today]);
  const deals = useMemo(() => dealRows.map(toDeal), [dealRows]);

  // Živé změny jídelníčku z druhého telefonu.
  useEffect(() => {
    const key = plansQuery(household.id).queryKey;
    const refresh = () => void qc.invalidateQueries({ queryKey: key });
    const filter = `household_id=eq.${household.id}`;
    const channel = supabase
      .channel(`plans-${household.id}-${Math.random().toString(36).slice(2)}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "plans", filter }, refresh)
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "plans", filter }, refresh)
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [qc, household.id]);

  // Synchronizace akcí při otevření aplikace, nejvýš jednou za 6 hodin. Bez vlastní adresy se berou výchozí akce.
  const sync = useServerFn(syncDeals);
  const synced = useRef(false);
  useEffect(() => {
    if (synced.current) return;
    const last = settings.dealsSyncedAt ? Date.parse(settings.dealsSyncedAt) : NaN;
    if (Number.isFinite(last) && Date.now() - last < SIX_HOURS) return;
    synced.current = true;
    sync({ data: { force: false } })
      .then((r) => {
        if (r.status !== "ok") return;
        void qc.invalidateQueries({ queryKey: dealsQuery().queryKey });
        void qc.invalidateQueries({ queryKey: householdQuery(user.id).queryKey });
      })
      .catch((e: unknown) => console.error(e));
  }, [sync, qc, user.id, settings.dealsCsvUrl, settings.dealsSyncedAt]);

  const saveSettings = useCallback(
    async (s: AppSettings) => {
      const json = asJson(s);
      const { error } = await supabase.from("households").update({ settings: json }).eq("id", household.id);
      if (error) throw error;
      qc.setQueryData(householdQuery(user.id).queryKey, (): Household => ({ ...household, settings: json }));
    },
    [qc, household, user.id],
  );

  const patchPlan = useCallback(
    async (id: string, patch: PlanPatch) => {
      const key = plansQuery(household.id).queryKey;
      qc.setQueryData(key, (old) => old?.map((p) => (p.id === id ? { ...p, ...patch } : p)));
      const row: { plan?: JsonValue; have?: JsonValue; bought?: JsonValue; spent?: number | null } = {};
      if (patch.plan !== undefined) row.plan = asJson(patch.plan);
      if (patch.have !== undefined) row.have = asJson(patch.have);
      if (patch.bought !== undefined) row.bought = asJson(patch.bought);
      if (patch.spent !== undefined) row.spent = patch.spent;
      const { error } = await supabase.from("plans").update(row).eq("id", id);
      if (error) {
        void qc.invalidateQueries({ queryKey: key });
        throw error;
      }
    },
    [qc, household.id],
  );

  const addPlan = useCallback(
    async (plan: Plan, have: Record<string, boolean>) => {
      const { error } = await supabase.from("plans").insert({
        household_id: household.id,
        start: plan.start,
        plan: asJson(plan),
        have: asJson(have),
      });
      if (error) throw error;
      await qc.invalidateQueries({ queryKey: plansQuery(household.id).queryKey });
    },
    [qc, household.id],
  );

  const value: AppData = {
    user,
    household,
    settings,
    dealRows,
    deals,
    plans,
    current: plans[0] ?? null,
    today,
    saveSettings,
    patchPlan,
    addPlan,
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

/** Sestavení nového jídelníčku: stav „Skládám…“, chyba jednou textem, tlačítko nikdy nezůstane viset. */
export function useGenerate() {
  const app = useApp();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = async (override?: AppSettings): Promise<boolean> => {
    if (busy) return false;
    setBusy(true);
    setError(null);
    try {
      // nechá prohlížeč vykreslit „Skládám…“, než začne počítat
      await new Promise((r) => setTimeout(r, 40));
      const base = override ?? app.settings;
      const s: AppSettings = { ...base, shopDate: rollShopDate(base.shopDate, app.today) };
      if (override || s.shopDate !== base.shopDate) await app.saveSettings(s);
      const have = app.current?.have ?? {};
      const plan = generatePlan(app.deals, s, have);
      if (!plan || !Array.isArray(plan.days)) throw new Error("Plan is empty");
      await app.addPlan(plan, have);
      return true;
    } catch (e) {
      console.error(e);
      setError("Jídelníček se nepodařilo sestavit. Zkus to prosím znovu.");
      return false;
    } finally {
      setBusy(false);
    }
  };

  return { busy, error, run };
}
