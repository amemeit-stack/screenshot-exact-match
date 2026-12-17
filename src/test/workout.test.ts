import { describe, expect, it } from "vitest";

import {
  SESSIONS,
  defaultWorkout,
  parseWorkout,
  pruneDone,
  videoUrl,
  weekDates,
  weekProgress,
} from "@/lib/workout";

describe("cvičení", () => {
  it("týden začíná v pondělí a končí v neděli, i když je dnes neděle", () => {
    expect(weekDates("2026-12-17").map((d) => d.date)).toEqual([
      "2026-12-14",
      "2026-12-15",
      "2026-12-16",
      "2026-12-17",
      "2026-12-18",
      "2026-12-19",
      "2026-12-20",
    ]);
    expect(weekDates("2026-12-20")[0]).toEqual({ date: "2026-12-14", key: "mon" });
    expect(weekDates("2026-12-21")[0]).toEqual({ date: "2026-12-21", key: "mon" });
  });

  it("výchozí týden: po A, út P, st B, čt P, pá Hot City, so P, ne volno; 6 cvičebních dnů", () => {
    const w = defaultWorkout();
    expect(Object.values(w.week)).toEqual(["A", "P", "B", "P", "H", "P", "R"]);
    expect(w.enabled).toBe(false);
    expect(weekProgress(w, "2026-12-17")).toEqual({ done: 0, planned: 6 });
  });

  it("počítá odcvičené dny jen v aktuálním týdnu", () => {
    const w = {
      ...defaultWorkout(),
      done: { "2026-12-14": true, "2026-12-16": true, "2026-12-10": true },
    };
    expect(weekProgress(w, "2026-12-17").done).toBe(2);
  });

  it("z uložených dat vezme jen platné hodnoty", () => {
    const w = parseWorkout({
      enabled: true,
      week: { mon: "B", tue: "X" },
      kg: { a1: 6 },
      done: { "2026-12-14": true, x: true },
    });
    expect(w.enabled).toBe(true);
    expect(w.week.mon).toBe("B");
    expect(w.week.tue).toBe("P");
    expect(w.kg).toEqual({ a1: "6" });
    expect(w.done).toEqual({ "2026-12-14": true });
    expect(w.wrist).toBe(true);
    expect(parseWorkout(null)).toEqual(defaultWorkout());
  });

  it("staré záznamy zahodí", () => {
    expect(pruneDone({ "2026-01-01": true, "2026-12-01": true }, "2026-12-17")).toEqual({
      "2026-12-01": true,
    });
  });

  it("program má trénink A se 4 cviky a B s 5 cviky a odkaz na video", () => {
    expect(SESSIONS.A.exercises).toHaveLength(4);
    expect(SESSIONS.B.exercises).toHaveLength(5);
    expect(videoUrl("dead bug exercise")).toBe(
      "https://www.youtube.com/results?search_query=dead%20bug%20exercise",
    );
  });
});

describe("výběr obchodů v akcích", () => {
  it("jde zakliknout víc obchodů naráz, ale ne odškrtnout všechny", async () => {
    const { toggleStoreList, dealsInStores } = await import("@/lib/deals");
    const a = toggleStoreList(["Lidl"], "Penny");
    expect(a).toEqual(["Lidl", "Penny"]);
    expect(toggleStoreList(a!, "Lidl")).toEqual(["Penny"]);
    expect(toggleStoreList(["Penny"], "Penny")).toBeNull();
    const rows = [{ store: "Lidl" }, { store: "Penny" }, { store: "Albert" }];
    expect(dealsInStores(rows, ["Lidl", "Penny"]).map((r) => r.store)).toEqual(["Lidl", "Penny"]);
  });
});
