import program from "@/data/workouts.json";
import { addDays, parseD } from "./planner";

export type ActivityKey = "A" | "B" | "P" | "H" | "R";
export type WeekKey = "mon" | "tue" | "wed" | "thu" | "fri" | "sat" | "sun";

export interface Exercise {
  id: string;
  name: string;
  sets: string;
  how: string;
  video: string;
}
export interface Session {
  name: string;
  minutes: number;
  exercises: Exercise[];
}

export const SESSIONS = program.sessions as Record<"A" | "B", Session>;
export const ACTIVITIES = program.activities as Record<
  ActivityKey,
  { name: string; link?: string }
>;
export const ACTIVITY_KEYS: ActivityKey[] = ["A", "B", "P", "H", "R"];
export const WEEK_KEYS: WeekKey[] = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];
export const WEEK_LABELS: Record<WeekKey, string> = {
  mon: "Pondělí",
  tue: "Úterý",
  wed: "Středa",
  thu: "Čtvrtek",
  fri: "Pátek",
  sat: "Sobota",
  sun: "Neděle",
};
export const TIPS = program.tips;
export const WRIST_WARNING = program.wristWarning;

/** Osobní nastavení cvičení. Ukládá se k účtu uživatele (user_metadata.workout), partner ho nevidí. */
export interface Workout {
  enabled: boolean;
  wrist: boolean;
  week: Record<WeekKey, ActivityKey>;
  kg: Record<string, string>;
  done: Record<string, boolean>;
}

export function defaultWorkout(): Workout {
  return {
    enabled: false,
    wrist: true,
    week: { ...(program.defaultWeek as Record<WeekKey, ActivityKey>) },
    kg: {},
    done: {},
  };
}

const isObj = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === "object" && !Array.isArray(v);

export function parseWorkout(raw: unknown): Workout {
  const d = defaultWorkout();
  if (!isObj(raw)) return d;
  const week = { ...d.week };
  const rw = raw["week"];
  if (isObj(rw)) {
    for (const k of WEEK_KEYS) {
      const v = rw[k];
      if (typeof v === "string" && (ACTIVITY_KEYS as string[]).includes(v))
        week[k] = v as ActivityKey;
    }
  }
  const kg: Record<string, string> = {};
  const rk = raw["kg"];
  if (isObj(rk))
    for (const [k, v] of Object.entries(rk))
      if (typeof v === "string" || typeof v === "number") kg[k] = String(v);
  const done: Record<string, boolean> = {};
  const rd = raw["done"];
  if (isObj(rd))
    for (const [k, v] of Object.entries(rd))
      if (v === true && /^\d{4}-\d{2}-\d{2}$/.test(k)) done[k] = true;
  return {
    enabled: raw["enabled"] === true,
    wrist: raw["wrist"] !== false,
    week,
    kg,
    done,
  };
}

/** Pondělí až neděle týdne, ve kterém je `today` (místní data YYYY-MM-DD). */
export function weekDates(today: string): { date: string; key: WeekKey }[] {
  const dow = parseD(today).getDay();
  const mon = addDays(today, -((dow + 6) % 7));
  return WEEK_KEYS.map((key, i) => ({ date: addDays(mon, i), key }));
}

/** Kolik dnů v týdnu je odcvičeno a kolik je naplánováno (bez volných dnů). */
export function weekProgress(w: Workout, today: string): { done: number; planned: number } {
  const days = weekDates(today);
  return {
    done: days.filter((d) => w.done[d.date]).length,
    planned: days.filter((d) => w.week[d.key] !== "R").length,
  };
}

/** Záznamy starší než 120 dní zahodíme, ať metadata účtu nerostou. */
export function pruneDone(done: Record<string, boolean>, today: string): Record<string, boolean> {
  const min = addDays(today, -120);
  return Object.fromEntries(Object.entries(done).filter(([d, v]) => v && d >= min));
}

export const videoUrl = (q: string) =>
  `https://www.youtube.com/results?search_query=${encodeURIComponent(q)}`;
