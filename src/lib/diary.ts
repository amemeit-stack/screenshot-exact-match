import { RM, recipeKcal, type Person, type Plan, type Slot } from "./planner";
import type { DiaryRow } from "./queries";

export const MEAL_SLOTS: Slot[] = ["breakfast", "grab", "lunch", "dinner"];
/** Řádek deníku pro celý den (voda, kcal navíc). */
export const DAY_SLOT = "day";

export type MealStatus = "ate" | "skipped" | null;

/** Klepnutí přepíná: nic → snědeno → jinak → nic. */
export function nextStatus(s: MealStatus): MealStatus {
  return s === null ? "ate" : s === "ate" ? "skipped" : null;
}

/** % jídel podle plánu = snědeno / (snědeno + jinak); bez záznamů null. */
export function planPct(rows: DiaryRow[]): number | null {
  const meals = rows.filter((r) => r.slot !== DAY_SLOT);
  const ate = meals.filter((r) => r.status === "ate").length;
  const marked = ate + meals.filter((r) => r.status === "skipped").length;
  return marked ? Math.round((ate / marked) * 100) : null;
}

/** Průměr kcal za dny, kdy je něco zapsáno jako snědené (včetně kcal navíc). */
export function avgKcal(rows: DiaryRow[], plan: Plan, person: Person, k: number): number | null {
  const days: number[] = [];
  for (let d = 0; d < 7; d++) {
    const day = plan.days[d];
    if (!day) continue;
    const ate = rows.filter((r) => r.day === d && r.status === "ate");
    if (!ate.length) continue;
    let kcal = rows.find((r) => r.day === d && r.slot === DAY_SLOT)?.extra_kcal ?? 0;
    for (const r of ate) {
      const recipe = MEAL_SLOTS.includes(r.slot as Slot) ? RM[day[r.slot as Slot]] : undefined;
      if (recipe) kcal += recipeKcal(recipe, person) * k;
    }
    days.push(kcal);
  }
  return days.length ? Math.round(days.reduce((a, b) => a + b, 0) / days.length) : null;
}
