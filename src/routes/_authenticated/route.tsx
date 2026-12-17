import { useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { Outlet, createFileRoute, redirect, useRouter, type ErrorComponentProps } from "@tanstack/react-router";
import { Suspense } from "react";

import { AppDataProvider } from "@/components/app-data";
import { Onboarding } from "@/components/onboarding";
import { BottomNav } from "@/components/shell";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { hasSetup } from "@/lib/app-settings";
import { dealsQuery, householdQuery, plansQuery } from "@/lib/queries";
import { workoutQuery } from "@/lib/workout-store";

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async () => {
    const { data } = await supabase.auth.getUser();
    if (!data.user) throw redirect({ to: "/auth" });
    return { user: { id: data.user.id, email: data.user.email ?? "" } };
  },
  loader: async ({ context }) => {
    const household = await context.queryClient.ensureQueryData(householdQuery(context.user.id));
    if (household) {
      await Promise.all([
        context.queryClient.ensureQueryData(plansQuery(household.id)),
        context.queryClient.ensureQueryData(dealsQuery()),
      ]);
    }
  },
  component: AppLayout,
  pendingComponent: Loading,
  errorComponent: LoadError,
  notFoundComponent: () => <p className="p-6 text-center">Tahle stránka neexistuje.</p>,
});

function Loading() {
  return <p className="p-10 text-center text-sm text-muted-foreground">Načítám…</p>;
}

function LoadError({ reset }: ErrorComponentProps) {
  const router = useRouter();
  return (
    <div className="mx-auto max-w-md p-8 text-center">
      <p className="font-semibold">Data se nepodařilo načíst.</p>
      <Button
        variant="cta"
        size="touch"
        className="mt-4"
        onClick={() => {
          void router.invalidate();
          reset();
        }}
      >
        Zkusit znovu
      </Button>
    </div>
  );
}

function AppLayout() {
  const { user } = Route.useRouteContext();
  const { data: household } = useSuspenseQuery(householdQuery(user.id));
  if (!household || !hasSetup(household.settings)) return <Onboarding userId={user.id} household={household} />;
  return (
    <Suspense fallback={<Loading />}>
      <AppDataProvider key={household.id} user={user} household={household}>
        <Outlet />
        <Nav userId={user.id} />
      </AppDataProvider>
    </Suspense>
  );
}

function Nav({ userId }: { userId: string }) {
  const { data } = useQuery(workoutQuery(userId));
  return <BottomNav workout={data?.enabled ?? false} />;
}
