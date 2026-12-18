import { queryOptions, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback } from "react";

import { supabase } from "@/integrations/supabase/client";
import { defaultProgress, parseProgress, type Progress } from "./progress";

export const progressQuery = (userId: string) =>
  queryOptions({
    queryKey: ["progress", userId],
    queryFn: async (): Promise<Progress> => {
      const { data, error } = await supabase.auth.getUser();
      if (error) throw error;
      return parseProgress(data.user?.user_metadata?.["progress"]);
    },
    staleTime: 60_000,
  });

let saving: Promise<unknown> = Promise.resolve();

/** Pokrok přihlášeného uživatele: data a uložení k účtu (hned se ukáže, pak se uloží). */
export function useProgress(userId: string) {
  const qc = useQueryClient();
  const opts = progressQuery(userId);
  const { data = defaultProgress(), isLoading } = useQuery(opts);
  const save = useCallback(
    (next: Progress) => {
      qc.setQueryData(opts.queryKey, next);
      const run = saving.then(async () => {
        const { error } = await supabase.auth.updateUser({
          data: { progress: qc.getQueryData(opts.queryKey) ?? defaultProgress() },
        });
        if (error) throw error;
      });
      saving = run.catch(() => undefined);
      return run.catch(async (e: unknown) => {
        await qc.invalidateQueries({ queryKey: opts.queryKey });
        throw e;
      });
    },
    [qc, opts.queryKey],
  );
  return { progress: data, isLoading, save };
}
