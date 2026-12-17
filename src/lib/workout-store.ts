import { queryOptions, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback } from "react";

import { supabase } from "@/integrations/supabase/client";
import { defaultWorkout, parseWorkout, type Workout } from "./workout";

export const workoutQuery = (userId: string) =>
  queryOptions({
    queryKey: ["workout", userId],
    queryFn: async (): Promise<Workout> => {
      const { data, error } = await supabase.auth.getUser();
      if (error) throw error;
      return parseWorkout(data.user?.user_metadata?.["workout"]);
    },
    staleTime: 60_000,
  });

export async function saveWorkout(w: Workout): Promise<void> {
  const { error } = await supabase.auth.updateUser({ data: { workout: w } });
  if (error) throw error;
}

let saving: Promise<unknown> = Promise.resolve();

/** Cvičení přihlášeného uživatele: data a uložení (hned se ukáže, pak se uloží k účtu). */
export function useWorkout(userId: string) {
  const qc = useQueryClient();
  const opts = workoutQuery(userId);
  const { data = defaultWorkout(), isLoading } = useQuery(opts);
  const update = useCallback(
    (patch: Partial<Workout>) => {
      const prev = qc.getQueryData(opts.queryKey) ?? defaultWorkout();
      qc.setQueryData(opts.queryKey, { ...prev, ...patch });
      // Ukládáme po jednom a vždy nejnovější stav, aby rychlé klepání nepřepsalo novější data staršími.
      const run = saving.then(() =>
        saveWorkout(qc.getQueryData(opts.queryKey) ?? defaultWorkout()),
      );
      saving = run.catch(() => undefined);
      return run.catch(async (e: unknown) => {
        await qc.invalidateQueries({ queryKey: opts.queryKey });
        throw e;
      });
    },
    [qc, opts.queryKey],
  );
  return { workout: data, isLoading, update };
}
