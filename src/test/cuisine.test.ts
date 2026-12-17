import { describe, expect, it } from "vitest";

import { defaultSettings } from "@/lib/app-settings";
import { ITEMS, RECIPES, RM, SLOTS, generatePlan, swapMeal, type Settings } from "@/lib/planner";

const ids = (plan: ReturnType<typeof generatePlan>) => plan.days.flatMap((d) => SLOTS.map(([s]) => d[s]).filter(Boolean));

describe("chutě domácnosti", () => {
  it("všechny suroviny receptů jsou v katalogu", () => {
    for (const r of RECIPES) for (const k of Object.keys(r.ingredients)) expect(ITEMS[k], `${r.id}: ${k}`).toBeTruthy();
  });

  it("bez české kuchyně se čistě česká jídla nikdy neobjeví (plán Mikaely a Jarka se nemění)", () => {
    const s: Settings = { ...defaultSettings("2026-12-17"), czech: false };
    for (let n = 0; n < 5; n++) {
      const plan = generatePlan([], s);
      expect(ids(plan).filter((id) => RM[id]?.czechOnly)).toEqual([]);
      const sw = swapMeal(plan, 0, "lunch", s, []);
      expect(ids(sw).filter((id) => RM[id]?.czechOnly)).toEqual([]);
    }
  });

  it("česká kuchyně s klasickými snídaněmi: žádné kaše a jogurty, hodně českých jídel", () => {
    const s: Settings = { ...defaultSettings("2026-12-17"), asian: false, czech: true, classicBreakfast: true };
    let czech = 0,
      total = 0;
    for (let n = 0; n < 5; n++) {
      const plan = generatePlan([], s);
      const all = ids(plan);
      expect(all.filter((id) => RM[id]?.porridge)).toEqual([]);
      const mains = plan.days.flatMap((d) => [d.lunch, d.dinner]);
      czech += mains.filter((id) => RM[id]?.czech).length;
      total += mains.length;
    }
    expect(czech / total).toBeGreaterThan(0.5);
  });
});
