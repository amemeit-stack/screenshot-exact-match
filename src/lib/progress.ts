import { addDays, parseD } from "./planner";

/** Jedno měření: datum (místní YYYY-MM-DD), váha v kg a obvod pasu v cm (obojí nepovinné). */
export interface Measure {
  date: string;
  kg?: number;
  waist?: number;
}

/** Osobní pokrok. Ukládá se k účtu uživatele (user_metadata.progress), ostatní v domácnosti ho nevidí. */
export interface Progress {
  goalKg?: number;
  entries: Measure[];
  photos: string[];
}

export const KG_PER_WEEK = 0.5;

export function defaultProgress(): Progress {
  return { entries: [], photos: [] };
}

const isObj = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === "object" && !Array.isArray(v);
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const num = (v: unknown, min: number, max: number) =>
  typeof v === "number" && Number.isFinite(v) && v >= min && v <= max ? v : undefined;

export function parseProgress(raw: unknown): Progress {
  if (!isObj(raw)) return defaultProgress();
  const entries: Measure[] = [];
  const re = raw["entries"];
  if (Array.isArray(re)) {
    for (const e of re) {
      if (!isObj(e) || typeof e["date"] !== "string" || !DATE.test(e["date"])) continue;
      const m: Measure = { date: e["date"] };
      const kg = num(e["kg"], 25, 300);
      const waist = num(e["waist"], 30, 250);
      if (kg !== undefined) m.kg = kg;
      if (waist !== undefined) m.waist = waist;
      if (m.kg !== undefined || m.waist !== undefined) entries.push(m);
    }
  }
  const rp = raw["photos"];
  const photos = Array.isArray(rp)
    ? rp.filter((d): d is string => typeof d === "string" && DATE.test(d))
    : [];
  const p: Progress = { entries: sortEntries(entries), photos: [...new Set(photos)].sort() };
  const g = num(raw["goalKg"], 25, 300);
  if (g !== undefined) p.goalKg = g;
  return p;
}

function sortEntries(e: Measure[]): Measure[] {
  return [...e].sort((a, b) => a.date.localeCompare(b.date));
}

/** Zapíše měření pro den (stejný den přepíše), nejvýš posledních 200 záznamů. */
export function addMeasure(p: Progress, m: Measure): Progress {
  const rest = p.entries.filter((e) => e.date !== m.date);
  return { ...p, entries: sortEntries([...rest, m]).slice(-200) };
}

export function removeMeasure(p: Progress, date: string): Progress {
  return { ...p, entries: p.entries.filter((e) => e.date !== date) };
}

const lastWith = (p: Progress, k: "kg" | "waist") =>
  [...p.entries].reverse().find((e) => e[k] !== undefined);
const firstWith = (p: Progress, k: "kg" | "waist") => p.entries.find((e) => e[k] !== undefined);

/** Shrnutí: poslední váha a pas, změna od prvního měření, zbývá do cíle a odhad týdnů při 0,5 kg týdně. */
export function summary(p: Progress) {
  const lk = lastWith(p, "kg");
  const fk = firstWith(p, "kg");
  const lw = lastWith(p, "waist");
  const fw = firstWith(p, "waist");
  const round1 = (n: number) => Math.round(n * 10) / 10;
  const kg = lk?.kg;
  const left = kg !== undefined && p.goalKg !== undefined ? round1(kg - p.goalKg) : undefined;
  return {
    kg,
    waist: lw?.waist,
    kgChange: lk && fk && lk !== fk ? round1(lk.kg! - fk.kg!) : undefined,
    waistChange: lw && fw && lw !== fw ? round1(lw.waist! - fw.waist!) : undefined,
    left,
    weeks: left !== undefined && left > 0 ? Math.ceil(left / KG_PER_WEEK) : undefined,
  };
}

/** Fotka je potřeba, když v tomhle měsíci ještě žádná není. */
export function photoDue(p: Progress, today: string): boolean {
  const month = today.slice(0, 7);
  return !p.photos.some((d) => d.startsWith(month));
}

/** Datum, kdy by při 0,5 kg týdně měl přijít cíl. */
export function goalDate(today: string, weeks: number): string {
  return addDays(today, weeks * 7);
}

export function monthName(date: string): string {
  return parseD(date).toLocaleDateString("cs-CZ", { month: "long", year: "numeric" });
}
