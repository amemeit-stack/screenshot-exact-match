import { describe, expect, it } from "vitest";

import { target } from "@/lib/planner";
import {
  addMeasure,
  defaultProgress,
  parseProgress,
  photoDue,
  removeMeasure,
  summary,
  type Progress,
} from "@/lib/progress";

describe("hubnutí a pokrok", () => {
  const p = {
    name: "Já",
    sex: "f" as const,
    age: 40,
    height: 160,
    weight: 61,
    activity: 1.375,
    goal: "lose" as const,
  };

  it("cíl Zhubnout a vyrýsovat: 61 kg, 160 cm, 40 let, lehká aktivita = 1 460 kcal a 110 g bílkovin", () => {
    expect(target(p)).toEqual({ kcal: 1460, protein: 110 });
  });

  it("kafíčka mimo plán se odečtou od cíle", () => {
    expect(target({ ...p, extraKcal: 50 }).kcal).toBe(1410);
    expect(target({ ...p, extraKcal: 5000 }).kcal).toBe(target({ ...p, extraKcal: 800 }).kcal);
  });

  it("měření: stejný den se přepíše, shrnutí počítá změny a týdny do cíle", () => {
    let pr: Progress = { ...defaultProgress(), goalKg: 52 };
    pr = addMeasure(pr, { date: "2026-12-18", kg: 61, waist: 78 });
    pr = addMeasure(pr, { date: "2027-01-15", kg: 59.5, waist: 75 });
    pr = addMeasure(pr, { date: "2027-01-15", kg: 59, waist: 75 });
    expect(pr.entries).toHaveLength(2);
    expect(summary(pr)).toEqual({
      kg: 59,
      waist: 75,
      kgChange: -2,
      waistChange: -3,
      left: 7,
      weeks: 14,
    });
    expect(removeMeasure(pr, "2027-01-15").entries).toHaveLength(1);
  });

  it("fotka jednou za měsíc", () => {
    expect(photoDue(defaultProgress(), "2026-12-18")).toBe(true);
    expect(photoDue({ ...defaultProgress(), photos: ["2026-12-01"] }, "2026-12-18")).toBe(false);
    expect(photoDue({ ...defaultProgress(), photos: ["2026-12-01"] }, "2027-01-02")).toBe(true);
  });

  it("z uložených dat vezme jen platné hodnoty", () => {
    const pr = parseProgress({
      goalKg: 52,
      entries: [
        { date: "2026-12-18", kg: 61 },
        { date: "x", kg: 3 },
        { date: "2026-12-19", kg: 1 },
      ],
      photos: ["2026-12-18", 5],
    });
    expect(pr).toEqual({
      goalKg: 52,
      entries: [{ date: "2026-12-18", kg: 61 }],
      photos: ["2026-12-18"],
    });
    expect(parseProgress(null)).toEqual(defaultProgress());
  });
});
