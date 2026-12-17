import { queryOptions } from "@tanstack/react-query";

import { supabase } from "@/integrations/supabase/client";
import type { Json } from "@/integrations/supabase/types";

/** JSON hodnota pro sloupce, které nesmí být null. */
export type JsonValue = NonNullable<Json>;
export const asJson = (v: unknown) => v as JsonValue;
import type { DealRow } from "./deals";
import type { Plan } from "./planner";

export interface Household {
  id: string;
  name: string;
  settings: JsonValue;
  invite_code: string;
}

export interface PlanRow {
  id: string;
  start: string;
  plan: Plan;
  have: Record<string, boolean>;
  bought: Record<string, boolean>;
  spent: number | null;
  created_at: string;
}

export interface DiaryRow {
  id: string;
  plan_id: string;
  day: number;
  slot: string;
  status: string | null;
  water: number;
  extra_kcal: number;
}

export const householdQuery = (userId: string) =>
  queryOptions({
    queryKey: ["household", userId],
    queryFn: async (): Promise<Household | null> => {
      const m = await supabase
        .from("household_members")
        .select("household_id")
        .eq("user_id", userId)
        .maybeSingle();
      if (m.error) throw m.error;
      if (!m.data) return null;
      const h = await supabase
        .from("households")
        .select("id, name, settings, invite_code")
        .eq("id", m.data.household_id)
        .maybeSingle();
      if (h.error) throw h.error;
      return h.data;
    },
  });

/** Posledních 12 týdnů, nejnovější první (aktuální plán = první). */
export const plansQuery = (householdId: string) =>
  queryOptions({
    queryKey: ["plans", householdId],
    queryFn: async (): Promise<PlanRow[]> => {
      const { data, error } = await supabase
        .from("plans")
        .select("id, start, plan, have, bought, spent, created_at")
        .eq("household_id", householdId)
        .order("created_at", { ascending: false })
        .order("id")
        .limit(12);
      if (error) throw error;
      return data.map((r) => ({
        id: r.id,
        start: r.start,
        plan: r.plan as unknown as Plan,
        have: (r.have ?? {}) as Record<string, boolean>,
        bought: (r.bought ?? {}) as Record<string, boolean>,
        spent: r.spent === null ? null : Number(r.spent),
        created_at: r.created_at,
      }));
    },
  });

export const dealsQuery = () =>
  queryOptions({
    queryKey: ["deals"],
    queryFn: async (): Promise<DealRow[]> => {
      const { data, error } = await supabase
        .from("deals")
        .select("id, store, item, name, pack, price, from, to, note, src")
        .order("to", { ascending: false })
        .order("id")
        .limit(1000);
      if (error) throw error;
      return data.map((r) => ({ ...r, pack: Number(r.pack), price: Number(r.price) }));
    },
  });

export const diaryQuery = (householdId: string, planIds: string[]) =>
  queryOptions({
    queryKey: ["diary", householdId, planIds.join(",")],
    queryFn: async (): Promise<DiaryRow[]> => {
      if (!planIds.length) return [];
      const { data, error } = await supabase
        .from("diary")
        .select("id, plan_id, day, slot, status, water, extra_kcal")
        .in("plan_id", planIds)
        .order("id")
        .limit(1000);
      if (error) throw error;
      return data;
    },
  });
