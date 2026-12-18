import { addDays, type Goal, type Person, type Plan, type Settings } from "./planner";

/** Nastavení domácnosti: Settings z planner.ts + adresa tabulky s akcemi. */
export type AppSettings = Settings & { dealsCsvUrl: string; dealsSyncedAt: string | null };

/** Výchozí akce z letáků pro domácnost, která nemá vlastní adresu tabulky. */
export const DEFAULT_DEALS_URL =
  "https://raw.githubusercontent.com/amemeit-stack/screenshot-exact-match/main/public/akce.json";

/** Adresa, ze které se akce načítají: vlastní, nebo výchozí, když je pole prázdné. */
export function dealsSourceUrl(raw: unknown): string {
  const own = typeof raw === "string" ? raw.trim() : "";
  return own || DEFAULT_DEALS_URL;
}

/** Domácnost má uložené nastavení (prošla úvodním nastavením). */
export function hasSetup(raw: unknown): boolean {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return false;
  const people = (raw as { people?: unknown }).people;
  return Array.isArray(people) && people.length > 0;
}

export const ALL_STORES = ["Lidl", "Kaufland", "Albert", "Billa", "Penny"];

export const GOAL_LABELS: Record<Goal, string> = {
  tone: "Vyrýsovat bříško a nohy",
  lose: "Zhubnout a vyrýsovat",
  keep: "Udržet",
  gain: "Nabrat svaly",
};

export const ACTIVITY_LABELS: [number, string][] = [
  [1.2, "Sedavá (1.2)"],
  [1.375, "Lehká (1.375)"],
  [1.55, "Střední (1.55)"],
  [1.725, "Vysoká (1.725)"],
  [1.9, "Velmi vysoká (1.9)"],
];

export const DIET_LABELS: Record<Settings["diet"], string> = {
  all: "Jíme všechno",
  pesc: "Bez masa, ryby ano",
  veg: "Vegetariánská",
};

export const NEW_PERSON: Person = {
  name: "",
  sex: "f",
  age: 30,
  height: 170,
  weight: 65,
  activity: 1.375,
  goal: "keep",
};

export function defaultSettings(today: string): AppSettings {
  return {
    // Nová domácnost začíná s jedním obecným člověkem, nikdy s údaji konkrétních lidí.
    people: [{ ...NEW_PERSON, name: "Já" }],
    monthlyBudget: 6000,
    shopDate: today,
    shopTime: "17:00",
    stores: [...ALL_STORES],
    diet: "all",
    noLactose: false,
    noGluten: false,
    avoid: "",
    asian: true,
    asianLevel: 1,
    czechLevel: 1,
    breakfast: "mix",
    treat: true,
    dealsCsvUrl: "",
    dealsSyncedAt: null,
  };
}

/** Doplní chybějící hodnoty uloženého nastavení výchozími. */
export function normalizeSettings(raw: unknown, today: string): AppSettings {
  const d = defaultSettings(today);
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return d;
  const r = raw as Partial<AppSettings>;
  const merged: AppSettings = { ...d, ...r };
  if (!Array.isArray(merged.people) || merged.people.length === 0) merged.people = d.people;
  if (!Array.isArray(merged.stores)) merged.stores = d.stores;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(merged.shopDate))) merged.shopDate = today;
  if (typeof merged.avoid !== "string") merged.avoid = "";
  // Starší domácnosti bez chutí: zachovat dosavadní plánování (asijská podle přepínače, česká jen základní).
  if (r.asianLevel === undefined) merged.asianLevel = r.asian === false ? 1 : 2;
  if (r.czechLevel === undefined) merged.czechLevel = 0;
  if (r.breakfast === undefined) delete merged.breakfast;
  return merged;
}

/** Den nákupu posune po celých týdnech, aby nebyl v minulosti (den v týdnu zůstává). */
export function rollShopDate(shopDate: string, today: string): string {
  let d = shopDate;
  while (d < today) d = addDays(d, 7);
  return d;
}

/** Plán je prošlý, když od jeho začátku uběhlo 7 a více dní. */
export function planExpired(start: string, today: string): boolean {
  return today >= addDays(start, 7);
}

/** Plán jde počítat jen pro stejný počet osob, pro jaký vznikl. */
export function planFits(plan: Plan, s: Settings): boolean {
  return Array.isArray(plan.days) && plan.days.length === 7 && plan.k.length === s.people.length;
}

/** Nastavení s dnem nákupu podle plánu (ceny a kalendář se počítají k začátku plánu). */
export function planSettings<T extends Settings>(s: T, plan: Plan): T {
  return { ...s, shopDate: plan.start };
}
