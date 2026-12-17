import { Link, createFileRoute } from "@tanstack/react-router";
import { ExternalLink, Play } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { useApp } from "@/components/app-data";
import { Card, Pill, Screen } from "@/components/shell";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { fmtDate, weekday } from "@/lib/format";
import { pageHead } from "@/lib/head";
import {
  ACTIVITIES,
  SESSIONS,
  TIPS,
  WRIST_WARNING,
  pruneDone,
  videoUrl,
  weekDates,
  weekProgress,
  type Exercise,
} from "@/lib/workout";
import { useWorkout } from "@/lib/workout-store";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/cviceni")({
  head: () => pageHead("Cvičení", "Můj týdenní cvičební program."),
  component: WorkoutPage,
});

const saveError = () => toast.error("Nepodařilo se uložit. Zkus to znovu.");

function WorkoutPage() {
  const { user, today } = useApp();
  const { workout, isLoading, update } = useWorkout(user.id);

  if (isLoading)
    return (
      <Screen title="Cvičení">
        <p className="text-sm text-muted-foreground">Načítám…</p>
      </Screen>
    );

  if (!workout.enabled) {
    return (
      <Screen title="Cvičení">
        <Card>
          <p className="text-sm text-muted-foreground">
            Cvičební program máš vypnutý. Zapneš ho v Profilu.
          </p>
          <Link
            to="/profil"
            className="mt-2 inline-flex min-h-11 items-center font-bold text-primary underline"
          >
            Přejít do Profilu
          </Link>
        </Card>
      </Screen>
    );
  }

  const days = weekDates(today);
  const prog = weekProgress(workout, today);

  const toggle = (date: string, on: boolean) => {
    const done = { ...workout.done };
    if (on) done[date] = true;
    else delete done[date];
    update({ done: pruneDone(done, today) }).catch(saveError);
  };

  const scrollTo = (id: string) =>
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });

  return (
    <Screen
      title="Cvičení"
      header={
        <p className="mt-1 text-sm font-semibold opacity-90">
          Odcvičeno {prog.done} z {prog.planned} tento týden
        </p>
      }
    >
      <Card>
        <h2 className="text-lg font-extrabold">Tento týden</h2>
        <p className="mt-1 text-sm text-muted-foreground">{TIPS[0]}</p>
        <ul className="mt-3 divide-y divide-border">
          {days.map(({ date, key }) => {
            const a = workout.week[key];
            const act = ACTIVITIES[a];
            const on = Boolean(workout.done[date]);
            const id = `fit-${date}`;
            return (
              <li
                key={date}
                className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 py-2"
              >
                <Checkbox
                  id={id}
                  className="size-6"
                  checked={on}
                  onCheckedChange={(v) => toggle(date, v === true)}
                  aria-label={`Odcvičeno ${weekday(date)} ${fmtDate(date)}`}
                />
                <label htmlFor={id} className="min-w-0">
                  <span className={cn("block font-semibold", on && "line-through opacity-60")}>
                    {weekday(date)} {fmtDate(date)}{" "}
                    {date === today ? <Pill tone="tomato">dnes</Pill> : null}
                  </span>
                  <span className="block truncate text-sm text-muted-foreground">{act.name}</span>
                </label>
                {a === "A" || a === "B" ? (
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-10 rounded-xl"
                    onClick={() => scrollTo(`trenink-${a}`)}
                  >
                    Cviky
                  </Button>
                ) : act.link ? (
                  <Button asChild variant="outline" size="sm" className="h-10 rounded-xl">
                    <a href={act.link} target="_blank" rel="noopener noreferrer">
                      Otevřít <ExternalLink className="size-4" aria-hidden />
                    </a>
                  </Button>
                ) : (
                  <span />
                )}
              </li>
            );
          })}
        </ul>
      </Card>

      {workout.wrist ? (
        <Card className="border-tomato/40">
          <h2 className="font-extrabold">⚠️ Zápěstí</h2>
          <p className="mt-1 text-sm text-muted-foreground">{WRIST_WARNING}</p>
        </Card>
      ) : null}

      {(["A", "B"] as const).map((k) => (
        <Card key={k} className="scroll-mt-4">
          <h2 id={`trenink-${k}`} className="scroll-mt-4 text-lg font-extrabold">
            {SESSIONS[k].name}
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Asi {SESSIONS[k].minutes} minut. {TIPS[1]}
          </p>
          <ul className="mt-2 divide-y divide-border">
            {SESSIONS[k].exercises.map((e) => (
              <ExerciseRow
                key={e.id}
                e={e}
                kg={workout.kg[e.id] ?? ""}
                onKg={(v) => update({ kg: { ...workout.kg, [e.id]: v } }).catch(saveError)}
              />
            ))}
          </ul>
        </Card>
      ))}
    </Screen>
  );
}

function ExerciseRow({ e, kg, onKg }: { e: Exercise; kg: string; onKg: (v: string) => void }) {
  const [val, setVal] = useState(kg);
  useEffect(() => setVal(kg), [kg]);
  const id = `kg-${e.id}`;
  return (
    <li className="py-3">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
        <div className="min-w-0">
          <p className="font-bold">
            {e.name} <Pill>{e.sets}</Pill>
          </p>
          <p className="mt-1 text-sm">{e.how}</p>
        </div>
        <div className="w-20">
          <label htmlFor={id} className="block text-xs font-semibold text-muted-foreground">
            kg
          </label>
          <Input
            id={id}
            type="number"
            inputMode="decimal"
            min={0}
            step={0.5}
            className="h-11 rounded-xl"
            value={val}
            onChange={(ev) => setVal(ev.target.value)}
            onBlur={() => val !== kg && onKg(val)}
          />
        </div>
      </div>
      <Button asChild variant="outline" size="sm" className="mt-2 h-10 rounded-xl">
        <a href={videoUrl(e.video)} target="_blank" rel="noopener noreferrer">
          <Play className="size-4" aria-hidden /> Ukázat na videu
        </a>
      </Button>
    </li>
  );
}
