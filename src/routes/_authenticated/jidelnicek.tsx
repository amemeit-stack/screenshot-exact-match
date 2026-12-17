import { createFileRoute } from "@tanstack/react-router";
import { RefreshCw } from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";

import { useApp, useGenerate } from "@/components/app-data";
import { FreezerBox } from "@/components/freezer-box";
import { RecipeSheet } from "@/components/recipe-sheet";
import { Bar, Card, Pill, Screen } from "@/components/shell";
import { Button } from "@/components/ui/button";
import { planExpired, planFits, planSettings } from "@/lib/app-settings";
import { fmtDate, kc, weekday } from "@/lib/format";
import { pageHead } from "@/lib/head";
import {
  RM,
  SLOTS,
  addDays,
  bestPrices,
  dayTotals,
  recipeKcal,
  shoppingList,
  swapMeal,
  target,
  weeklyBudget,
  type Recipe,
  type Slot,
} from "@/lib/planner";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/jidelnicek")({
  head: () => pageHead("Jídelníček", "Jídelníček na celý týden sestavený z aktuálních akcí."),
  component: MealPlanPage,
});

function MealPlanPage() {
  const app = useApp();
  const { settings, current, deals, today } = app;
  const gen = useGenerate();
  const [open, setOpen] = useState<Recipe | null>(null);
  const [swapping, setSwapping] = useState<string | null>(null);

  const fits = current !== null && planFits(current.plan, settings);
  const expired = !current || planExpired(current.start, today);
  const budget = weeklyBudget(settings);
  const week = useMemo(() => {
    if (!current || !fits) return null;
    const ps = planSettings(settings, current.plan);
    return shoppingList(current.plan, bestPrices(deals, ps), ps, current.have).week;
  }, [current, fits, settings, deals]);
  const over = week !== null && week > budget;

  const swap = async (d: number, slot: Slot) => {
    if (!current || swapping) return;
    setSwapping(`${d}-${slot}`);
    try {
      const next = swapMeal(current.plan, d, slot, planSettings(settings, current.plan), deals);
      await app.patchPlan(current.id, { plan: next });
    } catch (e) {
      console.error(e);
      toast.error("Jídlo se nepodařilo vyměnit.");
    } finally {
      setSwapping(null);
    }
  };

  return (
    <Screen
      title={current ? `Týden od ${fmtDate(current.start)}` : "Jídelníček"}
      header={
        <div className="mt-3 space-y-3">
          <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm font-semibold">
            {settings.people.map((p, i) => (
              <span key={i}>
                {p.name}: {target(p).kcal.toLocaleString("cs-CZ")} kcal
              </span>
            ))}
          </div>
          <div>
            <div className="flex items-baseline justify-between text-sm">
              <span className="font-semibold">Rozpočet na týden</span>
              <span className={cn("font-extrabold", over && "rounded-md bg-tomato px-1.5 text-tomato-foreground")}>
                {week !== null ? `${kc(week)} z ${kc(budget)}` : kc(budget)}
              </span>
            </div>
            <div className="mt-1 h-2 overflow-hidden rounded-full bg-header-foreground/25">
              <div
                className={cn("h-full rounded-full", over ? "bg-tomato" : "bg-header-foreground")}
                style={{ width: `${week !== null ? Math.min(100, Math.round((week / budget) * 100)) : 0}%` }}
              />
            </div>
          </div>
        </div>
      }
    >
      <div>
        <Button
          variant={expired || !fits ? "cta" : "outline"}
          size="touch"
          className="w-full"
          disabled={gen.busy}
          onClick={() => void gen.run()}
        >
          {gen.busy ? "Skládám…" : expired ? "Nový týden z akcí" : "Nový jídelníček"}
        </Button>
        {gen.error ? (
          <p role="alert" className="mt-2 text-sm font-semibold text-destructive">
            {gen.error}
          </p>
        ) : null}
      </div>

      <FreezerBox max={3} withLink />

      {!current ? (
        <Card>
          <p className="text-sm text-muted-foreground">
            Zatím tu není žádný jídelníček. Klepni na „Nový týden z akcí“ a sestavím ho podle vašeho profilu.
          </p>
        </Card>
      ) : !fits ? (
        <Card>
          <p className="text-sm text-muted-foreground">
            Tenhle jídelníček vznikl pro jiný počet osob, než je teď v Profilu. Sestav prosím nový.
          </p>
        </Card>
      ) : (
        current.plan.days.map((day, d) => {
          const date = addDays(current.start, d);
          const veg = settings.people[0] ? dayTotals(day, 1, settings.people[0]).veg : 0;
          return (
            <Card key={d} className={cn("p-0", date === today && "border-primary")}>
              <h2 className="flex items-center gap-2 px-4 pt-3 text-base font-extrabold">
                {weekday(date)} {fmtDate(date)}
                {date === today ? <Pill tone="green">dnes</Pill> : null}
              </h2>
              <ul className="mt-1 divide-y divide-border">
                {SLOTS.map(([slot, label]) => {
                  const r = RM[day[slot]];
                  if (!r) return null;
                  const isMain = slot === "lunch" || slot === "dinner";
                  const cook = slot === "lunch" ? day.lunchCook : slot === "dinner" ? day.dinnerCook : false;
                  const treat = slot === "dinner" && day.treat;
                  return (
                    <li key={slot} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-1 pr-2 pl-4">
                      <button type="button" className="min-h-14 py-2 text-left" onClick={() => setOpen(r)}>
                        <div className="text-xs font-bold text-muted-foreground">{label}</div>
                        <div className="text-sm leading-snug font-bold">{r.name}</div>
                        <div className="mt-0.5 text-xs text-muted-foreground">
                          {settings.people
                            .map((p, i) => `${p.name} ${Math.round(recipeKcal(r, p) * (current.plan.k[i] ?? 1))}`)
                            .join(" · ")}{" "}
                          kcal
                        </div>
                        <div className="mt-1 flex flex-wrap gap-1 empty:hidden">
                          {cook && r.batch ? <Pill tone="green">vaříš várku: {r.batch}</Pill> : null}
                          {isMain && r.type === "main" && !cook ? <Pill>z várky</Pill> : null}
                          {treat ? <Pill tone="tomato">na zaprasení 🍔</Pill> : null}
                        </div>
                      </button>
                      <Button
                        variant="ghost"
                        size="iconTouch"
                        aria-label={`Vyměnit: ${label}, ${weekday(date)}`}
                        disabled={swapping !== null}
                        onClick={() => void swap(d, slot)}
                      >
                        <RefreshCw className={cn("size-5!", swapping === `${d}-${slot}` && "animate-spin")} />
                      </Button>
                    </li>
                  );
                })}
              </ul>
              <div className="space-y-2 rounded-b-2xl bg-muted/60 px-4 py-3">
                {settings.people.map((p, i) => {
                  const t = target(p);
                  const x = dayTotals(day, current.plan.k[i] ?? 1, p);
                  return (
                    <div key={i} className="text-xs">
                      <div className="flex justify-between font-semibold">
                        <span>{p.name}</span>
                        <span>
                          {Math.round(x.kcal)} / {t.kcal} kcal · {Math.round(x.protein)} / {t.protein} g bílkovin
                        </span>
                      </div>
                      <div className="mt-1 grid grid-cols-2 gap-2">
                        <Bar value={x.kcal} max={t.kcal} over={x.kcal > t.kcal * 1.1} />
                        <Bar value={x.protein} max={t.protein} />
                      </div>
                    </div>
                  );
                })}
                <div className="flex items-center gap-2 text-xs font-semibold">
                  <span>Ovoce a zelenina</span>
                  <span className="flex gap-1" role="img" aria-label={`${Math.min(veg, 5)} z 5 porcí`}>
                    {[0, 1, 2, 3, 4].map((n) => (
                      <span key={n} className={cn("size-2.5 rounded-full", n < veg ? "bg-primary" : "bg-border")} />
                    ))}
                  </span>
                </div>
              </div>
            </Card>
          );
        })
      )}

      <RecipeSheet
        recipe={open}
        people={settings.people}
        k={current?.plan.k ?? []}
        onClose={() => setOpen(null)}
      />
    </Screen>
  );
}
