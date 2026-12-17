import { describe, expect, it } from "vitest";

import { defaultSettings, normalizeSettings } from "@/lib/app-settings";
import { ITEMS, RECIPES, RM, SLOTS, generatePlan, swapMeal, type Settings } from "@/lib/planner";

const ids = (plan: ReturnType<typeof generatePlan>) =>
  plan.days.flatMap((d) => SLOTS.map(([s]) => d[s]).filter(Boolean));
const today = "2026-12-17";

describe("chutě domácnosti", () => {
  it("všechny suroviny receptů jsou v katalogu", () => {
    for (const r of RECIPES)
      for (const k of Object.keys(r.ingredients)) expect(ITEMS[k], `${r.id}: ${k}`).toBeTruthy();
  });

  it("domácnost uložená před chutěmi plánuje jako dřív: hodně Asie, žádná čistě česká jídla", () => {
    const { asianLevel, czechLevel, breakfast, ...old } = defaultSettings(today);
    void asianLevel;
    void czechLevel;
    void breakfast;
    const s = normalizeSettings({ ...old, asian: true }, today);
    expect([s.asianLevel, s.czechLevel, s.breakfast]).toEqual([2, 0, undefined]);
    for (let n = 0; n < 5; n++) {
      const plan = generatePlan([], s);
      expect(ids(plan).filter((id) => RM[id]?.czechOnly)).toEqual([]);
      expect(ids(swapMeal(plan, 0, "lunch", s, [])).filter((id) => RM[id]?.czechOnly)).toEqual([]);
    }
  });

  it("víc Asie, snídaně mix: asijských hlavních jídel je většina a objeví se i pečivo se šunkou", () => {
    const s: Settings = {
      ...defaultSettings(today),
      asianLevel: 2,
      czechLevel: 1,
      breakfast: "mix",
    };
    let asian = 0,
      mains = 0,
      czechBreakfast = 0;
    for (let n = 0; n < 15; n++) {
      const plan = generatePlan([], s);
      const m = plan.days
        .flatMap((d) => [d.lunch, d.dinner])
        .filter((id) => RM[id]?.type === "main");
      asian += m.filter((id) => RM[id]?.asian).length;
      mains += m.length;
      czechBreakfast += plan.days.filter((d) => RM[d.breakfast]?.czechOnly).length;
    }
    expect(asian / mains).toBeGreaterThan(0.5);
    expect(czechBreakfast).toBeGreaterThan(0);
  });

  it("česká klasika: žádné kaše a jogurty, většina hlavních jídel česká", () => {
    const s: Settings = {
      ...defaultSettings(today),
      asian: false,
      asianLevel: 0,
      czechLevel: 2,
      breakfast: "classic",
    };
    let czech = 0,
      total = 0;
    for (let n = 0; n < 5; n++) {
      const plan = generatePlan([], s);
      expect(ids(plan).filter((id) => RM[id]?.porridge)).toEqual([]);
      const m = plan.days.flatMap((d) => [d.lunch, d.dinner]);
      czech += m.filter((id) => RM[id]?.czech).length;
      total += m.length;
    }
    expect(czech / total).toBeGreaterThan(0.5);
  });
});

describe("pestrost", () => {
  it("snídaně i svačiny do ruky se během týdne neopakují", () => {
    for (const s of [
      defaultSettings(today),
      { ...defaultSettings(today), czechLevel: 2 as const, breakfast: "classic" as const },
    ]) {
      for (let n = 0; n < 10; n++) {
        const plan = generatePlan([], s);
        for (const slot of ["breakfast", "grab"] as const) {
          const v = plan.days.map((d) => d[slot]);
          expect(new Set(v).size, `${slot}: ${v.join(",")}`).toBe(7);
        }
      }
    }
  });
});
