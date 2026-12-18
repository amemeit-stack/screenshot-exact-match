import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, createFileRoute } from "@tanstack/react-router";
import { Minus, Plus } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { useApp } from "@/components/app-data";
import { ProgressCard } from "@/components/progress-card";
import { Card, Screen, Tile } from "@/components/shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";
import { planFits, planSettings } from "@/lib/app-settings";
import { DAY_SLOT, avgKcal, nextStatus, planPct, type MealStatus } from "@/lib/diary";
import { fmtDate, kc, weekday } from "@/lib/format";
import { pageHead } from "@/lib/head";
import { SLOTS, addDays, bestPrices, shoppingList, weeklyBudget, type Slot } from "@/lib/planner";
import { diaryQuery, type DiaryRow } from "@/lib/queries";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/denik")({
  head: () => pageHead("Deník", "Co jsme opravdu snědli, vypili a utratili."),
  component: DiaryPage,
});

function DiaryPage() {
  const app = useApp();
  const { current, plans, settings, deals, household, today } = app;
  const qc = useQueryClient();
  const opts = diaryQuery(household.id, plans.map((p) => p.id));
  const { data: rows = [], isError } = useQuery(opts);
  const [spent, setSpent] = useState("");
  useEffect(() => {
    setSpent(current?.spent != null ? String(current.spent) : "");
  }, [current?.id, current?.spent]);

  if (!current) {
    return (
      <Screen title="Deník">
        <Card>
          <p className="text-sm text-muted-foreground">Deník se vede k jídelníčku. Nejdřív ho sestav.</p>
          <Link to="/jidelnicek" className="mt-2 inline-flex min-h-11 items-center font-bold text-primary underline">
            Přejít na jídelníček
          </Link>
        </Card>
        <ProgressCard userId={app.user.id} today={today} />
      </Screen>
    );
  }

  const mine = rows.filter((r) => r.plan_id === current.id);
  const find = (day: number, slot: string) => mine.find((r) => r.day === day && r.slot === slot);
  const budget = weeklyBudget(settings);
  const person = settings.people[0];
  const pct = planPct(mine);
  const avg = person ? avgKcal(mine, current.plan, person, current.plan.k[0] ?? 1) : null;
  const water = mine.reduce((a, r) => a + r.water, 0);

  const write = async (day: number, slot: string, patch: Partial<Pick<DiaryRow, "status" | "water" | "extra_kcal">>) => {
    const old = find(day, slot);
    const next = {
      plan_id: current.id,
      day,
      slot,
      status: old?.status ?? null,
      water: old?.water ?? 0,
      extra_kcal: old?.extra_kcal ?? 0,
      ...patch,
    };
    qc.setQueryData(opts.queryKey, (list) => [
      ...(list ?? []).filter((r) => !(r.plan_id === current.id && r.day === day && r.slot === slot)),
      { id: old?.id ?? `tmp-${day}-${slot}`, ...next },
    ]);
    const { error } = await supabase.from("diary").upsert(next, { onConflict: "plan_id,day,slot" });
    if (error) toast.error("Záznam se nepodařilo uložit.");
    void qc.invalidateQueries({ queryKey: ["diary", household.id] });
  };

  const saveSpent = () => {
    const v = spent.trim() === "" ? null : Number(spent.replace(",", "."));
    if (v !== null && !(v >= 0)) return void toast.error("Zadej prosím částku jako číslo.");
    if (v === current.spent) return;
    app.patchPlan(current.id, { spent: v }).catch(() => toast.error("Útratu se nepodařilo uložit."));
  };

  const past = plans.slice(1);

  return (
    <Screen title="Deník" header={<p className="mt-1 text-sm font-semibold opacity-90">Týden od {fmtDate(current.start)}</p>}>
      {isError ? (
        <p role="alert" className="text-sm font-semibold text-destructive">Deník se nepodařilo načíst.</p>
      ) : null}
      <div className="grid grid-cols-2 gap-3">
        <Tile label="Jídel podle plánu" value={pct === null ? "–" : `${pct} %`} />
        <Tile label={`Průměr kcal${person ? ` (${person.name})` : ""}`} value={avg === null ? "–" : avg.toLocaleString("cs-CZ")} />
        <Tile label="Sklenice vody" value={String(water)} />
        <Tile
          label="Utraceno"
          value={current.spent === null ? "–" : kc(current.spent)}
          sub={`z ${kc(budget)} na týden`}
          over={current.spent !== null && current.spent > budget}
        />
      </div>

      <Card>
        <label htmlFor="spent" className="text-sm font-bold">
          Kolik jsme za nákup opravdu utratili
        </label>
        <div className="mt-2 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
          <Input
            id="spent"
            inputMode="decimal"
            className="h-12 rounded-xl text-lg"
            value={spent}
            onChange={(e) => setSpent(e.target.value)}
            onBlur={saveSpent}
          />
          <span className="font-bold">Kč</span>
        </div>
      </Card>

      {current.plan.days.map((_, d) => {
        const date = addDays(current.start, d);
        const dayRow = find(d, DAY_SLOT);
        const glasses = dayRow?.water ?? 0;
        return (
          <Card key={d} className={cn(date === today && "border-primary")}>
            <h2 className="text-base font-extrabold">
              {weekday(date)} {fmtDate(date)}
            </h2>
            <div className="mt-2 grid grid-cols-2 gap-2">
              {SLOTS.map(([slot, label]) => {
                const status = (find(d, slot)?.status ?? null) as MealStatus;
                return (
                  <button
                    key={slot}
                    type="button"
                    onClick={() => void write(d, slot satisfies Slot, { status: nextStatus(status) })}
                    aria-label={`${label}: ${status === "ate" ? "snědeno" : status === "skipped" ? "jinak" : "nezapsáno"}`}
                    className={cn(
                      "min-h-12 rounded-xl border px-3 text-left text-sm font-bold",
                      status === "ate" && "border-primary bg-primary text-primary-foreground",
                      status === "skipped" && "border-tomato bg-tomato-soft",
                      status === null && "border-border",
                    )}
                  >
                    {status === "ate" ? "✓ " : status === "skipped" ? "✗ " : ""}
                    {label}
                  </button>
                );
              })}
            </div>
            <div className="mt-3 grid grid-cols-2 gap-3">
              <div>
                <div className="text-xs font-semibold text-muted-foreground">Voda (sklenice)</div>
                <div className="mt-1 flex items-center gap-2">
                  <Button
                    variant="outline"
                    size="iconTouch"
                    aria-label={`Ubrat sklenici, ${weekday(date)}`}
                    disabled={glasses <= 0}
                    onClick={() => void write(d, DAY_SLOT, { water: Math.max(0, glasses - 1) })}
                  >
                    <Minus />
                  </Button>
                  <span className="w-8 text-center text-lg font-extrabold">{glasses}</span>
                  <Button
                    variant="outline"
                    size="iconTouch"
                    aria-label={`Přidat sklenici, ${weekday(date)}`}
                    onClick={() => void write(d, DAY_SLOT, { water: glasses + 1 })}
                  >
                    <Plus />
                  </Button>
                </div>
              </div>
              <div>
                <label htmlFor={`extra-${d}`} className="text-xs font-semibold text-muted-foreground">
                  Navíc kcal
                </label>
                <Input
                  id={`extra-${d}`}
                  key={dayRow?.extra_kcal ?? 0}
                  inputMode="numeric"
                  className="mt-1 h-11 rounded-xl"
                  defaultValue={dayRow?.extra_kcal ? String(dayRow.extra_kcal) : ""}
                  onBlur={(e) => {
                    const v = Math.max(0, Math.round(Number(e.target.value) || 0));
                    if (v !== (dayRow?.extra_kcal ?? 0)) void write(d, DAY_SLOT, { extra_kcal: v });
                  }}
                />
              </div>
            </div>
          </Card>
        );
      })}

      <Card>
        <h2 className="text-lg font-extrabold">Minulé týdny</h2>
        {past.length === 0 ? (
          <p className="mt-1 text-sm text-muted-foreground">Zatím tu žádný minulý týden není.</p>
        ) : (
          <ul className="mt-2 divide-y divide-border">
            {past.map((p) => {
              const ps = planSettings(settings, p.plan);
              const listPrice = planFits(p.plan, settings)
                ? shoppingList(p.plan, bestPrices(deals, ps), ps, p.have).pay
                : null;
              const pp = planPct(rows.filter((r) => r.plan_id === p.id));
              return (
                <li key={p.id} className="py-2 text-sm">
                  <div className="font-bold">Týden od {fmtDate(p.start)}</div>
                  <div className="text-muted-foreground">
                    plán {pp === null ? "–" : `${pp} %`} · podle seznamu {listPrice === null ? "–" : kc(listPrice)} · utraceno{" "}
                    {p.spent === null ? "–" : kc(p.spent)}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Card>
      <ProgressCard userId={app.user.id} today={today} />
    </Screen>
  );
}
