import { Camera, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { Card } from "@/components/shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { fmtDate } from "@/lib/format";
import {
  KG_PER_WEEK,
  addMeasure,
  goalDate,
  monthName,
  photoDue,
  removeMeasure,
  summary,
} from "@/lib/progress";
import { useProgress } from "@/lib/progress-store";

const parseNum = (v: string) => {
  const n = Number(v.replace(",", ".").trim());
  return v.trim() && Number.isFinite(n) ? n : undefined;
};
const fmt = (n: number) => n.toLocaleString("cs-CZ", { maximumFractionDigits: 1 });
const signed = (n: number, unit: string) =>
  `${n > 0 ? "+" : n < 0 ? "−" : ""}${fmt(Math.abs(n))} ${unit}`;

/** Můj pokrok: váha, obvod pasu a měsíční fotka. Jen pro přihlášeného uživatele. */
export function ProgressCard({ userId, today }: { userId: string; today: string }) {
  const { progress, save } = useProgress(userId);
  const [kg, setKg] = useState("");
  const [waist, setWaist] = useState("");
  const [goal, setGoal] = useState(progress.goalKg ? String(progress.goalKg) : "");
  useEffect(() => setGoal(progress.goalKg ? String(progress.goalKg) : ""), [progress.goalKg]);

  const fail = () => toast.error("Nepodařilo se uložit. Zkus to znovu.");
  const s = summary(progress);
  const due = photoDue(progress, today);

  const addEntry = () => {
    const k = parseNum(kg);
    const w = parseNum(waist);
    if (
      (k !== undefined && (k < 25 || k > 300)) ||
      (w !== undefined && (w < 30 || w > 250)) ||
      (k === undefined && w === undefined)
    ) {
      return void toast.error("Zadej váhu v kg nebo obvod pasu v cm.");
    }
    save(
      addMeasure(progress, {
        date: today,
        ...(k !== undefined ? { kg: k } : {}),
        ...(w !== undefined ? { waist: w } : {}),
      }),
    )
      .then(() => {
        setKg("");
        setWaist("");
        toast.success("Zapsáno.");
      })
      .catch(fail);
  };

  const saveGoal = () => {
    const g = parseNum(goal);
    if (g === progress.goalKg) return;
    if (g !== undefined && (g < 25 || g > 300))
      return void toast.error("Cílová váha musí být v kg.");
    const next = { ...progress };
    if (g === undefined) delete next.goalKg;
    else next.goalKg = g;
    save(next).catch(fail);
  };

  const photoDone = () => save({ ...progress, photos: [...progress.photos, today] }).catch(fail);

  return (
    <Card>
      <h2 className="text-lg font-extrabold">Můj pokrok</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Nesleduj jen váhu. Se svaly můžeš vypadat líp i s pár kily navíc, proto si piš i pas. Vidíš
        to jen ty.
      </p>

      <div className="mt-3 grid grid-cols-2 gap-3">
        <div className="rounded-2xl border border-border p-3">
          <div className="text-xs font-semibold text-muted-foreground">Váha</div>
          <div className="text-xl font-extrabold">
            {s.kg !== undefined ? `${fmt(s.kg)} kg` : "–"}
          </div>
          {s.kgChange !== undefined ? (
            <div className="text-xs text-muted-foreground">
              {signed(s.kgChange, "kg")} od začátku
            </div>
          ) : null}
        </div>
        <div className="rounded-2xl border border-border p-3">
          <div className="text-xs font-semibold text-muted-foreground">Pas</div>
          <div className="text-xl font-extrabold">
            {s.waist !== undefined ? `${fmt(s.waist)} cm` : "–"}
          </div>
          {s.waistChange !== undefined ? (
            <div className="text-xs text-muted-foreground">
              {signed(s.waistChange, "cm")} od začátku
            </div>
          ) : null}
        </div>
      </div>

      {s.left !== undefined ? (
        <p className="mt-3 rounded-xl bg-secondary px-3 py-2 text-sm font-bold text-secondary-foreground">
          {s.left > 0
            ? `Do cíle ${fmt(progress.goalKg!)} kg zbývá ${fmt(s.left)} kg. Při zdravém tempu ${fmt(KG_PER_WEEK)} kg týdně asi ${s.weeks} týdnů, kolem ${fmtDate(goalDate(today, s.weeks!))}.`
            : `Cíl ${fmt(progress.goalKg!)} kg je splněný. Teď v Profilu přepni cíl na Udržet nebo Vyrýsovat.`}
        </p>
      ) : null}

      <div className="mt-4 grid grid-cols-2 gap-3">
        <div>
          <label htmlFor="pr-kg" className="text-sm font-semibold">
            Dnešní váha (kg)
          </label>
          <Input
            id="pr-kg"
            inputMode="decimal"
            className="mt-1 h-11 rounded-xl"
            value={kg}
            onChange={(e) => setKg(e.target.value)}
          />
        </div>
        <div>
          <label htmlFor="pr-waist" className="text-sm font-semibold">
            Pas (cm)
          </label>
          <Input
            id="pr-waist"
            inputMode="decimal"
            className="mt-1 h-11 rounded-xl"
            value={waist}
            onChange={(e) => setWaist(e.target.value)}
          />
        </div>
      </div>
      <Button variant="default" size="touch" className="mt-3 w-full" onClick={addEntry}>
        Zapsat
      </Button>

      <label htmlFor="pr-goal" className="mt-4 block text-sm font-semibold">
        Cílová váha (kg)
      </label>
      <Input
        id="pr-goal"
        inputMode="decimal"
        className="mt-1 h-11 rounded-xl"
        placeholder="např. 52"
        value={goal}
        onChange={(e) => setGoal(e.target.value)}
        onBlur={saveGoal}
      />

      <div className="mt-4 rounded-2xl border border-border p-3">
        <p className="flex items-center gap-2 font-bold">
          <Camera className="size-5" aria-hidden /> Fotka za {monthName(today)}
        </p>
        <p className="mt-1 text-sm text-muted-foreground">
          {due
            ? "Jednou za měsíc se vyfoť zepředu a z boku, ve stejném světle a oblečení. Fotky zůstávají jen v tvém telefonu."
            : "Tenhle měsíc máš hotovo. Další fotku si appka připomene příští měsíc."}
        </p>
        {due ? (
          <Button variant="outline" size="touch" className="mt-2 w-full" onClick={photoDone}>
            Mám vyfoceno
          </Button>
        ) : null}
      </div>

      {progress.entries.length ? (
        <ul className="mt-4 divide-y divide-border">
          {[...progress.entries]
            .reverse()
            .slice(0, 8)
            .map((e) => (
              <li key={e.date} className="flex min-h-11 items-center justify-between gap-3 text-sm">
                <span className="font-semibold">{fmtDate(e.date)}</span>
                <span className="text-muted-foreground">
                  {[
                    e.kg !== undefined ? `${fmt(e.kg)} kg` : null,
                    e.waist !== undefined ? `pas ${fmt(e.waist)} cm` : null,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
                <Button
                  variant="ghost"
                  size="iconTouch"
                  aria-label={`Smazat měření ${fmtDate(e.date)}`}
                  onClick={() => save(removeMeasure(progress, e.date)).catch(fail)}
                >
                  <Trash2 className="size-4" aria-hidden />
                </Button>
              </li>
            ))}
        </ul>
      ) : null}
    </Card>
  );
}
