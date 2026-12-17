import { describe, expect, it } from "vitest";

import { defaultSettings, planExpired, rollShopDate } from "@/lib/app-settings";
import { dealStatus, dealsInStores, parseDealsImport } from "@/lib/deals";
import { target, weeklyBudget } from "@/lib/planner";

describe("výchozí domácnost", () => {
  const s = defaultSettings("2026-12-17");
  it("má rozpočet 6 000 Kč měsíčně, tedy 1 385 Kč týdně", () => {
    expect(s.monthlyBudget).toBe(6000);
    expect(weeklyBudget(s)).toBe(1385);
  });
  it("má Mikaelu a Jarka, pět obchodů a vynechává cizrnu a hummus", () => {
    expect(s.people.map((p) => [p.name, p.sex, p.age, p.height, p.weight, p.activity, p.goal])).toEqual([
      ["Mikaela", "f", 40, 160, 57, 1.375, "tone"],
      ["Jarek", "m", 32, 185, 90, 1.55, "keep"],
    ]);
    expect(s.stores).toEqual(["Lidl", "Kaufland", "Albert", "Billa", "Penny"]);
    expect(s.avoid).toBe("cizrna, hummus");
    expect([s.diet, s.asian, s.treat, s.shopTime]).toEqual(["all", true, true, "17:00"]);
    expect(target(s.people[0]!).kcal).toBeGreaterThan(1000);
  });
});

describe("týden", () => {
  it("plán je prošlý až sedmý den od začátku", () => {
    expect(planExpired("2026-12-10", "2026-12-16")).toBe(false);
    expect(planExpired("2026-12-10", "2026-12-17")).toBe(true);
  });
  it("den nákupu se posouvá po týdnech a nikdy nezůstane v minulosti", () => {
    expect(rollShopDate("2026-12-17", "2026-12-17")).toBe("2026-12-17");
    expect(rollShopDate("2026-12-03", "2026-12-17")).toBe("2026-12-17");
    expect(rollShopDate("2026-12-05", "2026-12-17")).toBe("2026-12-19");
  });
});

describe("akce", () => {
  it("ukáže jen akce ze zaškrtnutých obchodů, ostatní až na vyžádání", () => {
    const rows = [{ store: "Lidl" }, { store: "Tesco" }, { store: "Albert" }];
    expect(dealsInStores(rows, ["Lidl", "Albert"])).toEqual([{ store: "Lidl" }, { store: "Albert" }]);
    expect(dealsInStores(rows, ["Lidl", "Albert"], true)).toEqual(rows);
    expect(dealsInStores(rows, ["Penny"])).toEqual([]);
  });
  it("rozliší akci, která teprve začne, běží a skončila", () => {
    const d = { from: "2026-12-10", to: "2026-12-16" };
    expect(dealStatus(d, "2026-12-09")).toBe("upcoming");
    expect(dealStatus(d, "2026-12-10")).toBe("live");
    expect(dealStatus(d, "2026-12-16")).toBe("live");
    expect(dealStatus(d, "2026-12-17")).toBe("ended");
  });
  it("načte CSV se sloupci id,store,item,name,pack,price,from,to,note", () => {
    const csv =
      'id,store,item,name,pack,price,from,to,note\nl1,Lidl,kure,"Kuřecí prsa, chlazená",500,"69,90",2026-12-14,2026-12-20,XXL\nbad,Lidl,kure,x,0,10,2026-12-14,2026-12-20,';
    const { rows, errors } = parseDealsImport(csv, "import");
    expect(rows).toEqual([
      {
        id: "l1",
        store: "Lidl",
        item: "kure",
        name: "Kuřecí prsa, chlazená",
        pack: 500,
        price: 69.9,
        from: "2026-12-14",
        to: "2026-12-20",
        note: "XXL",
        src: "import",
      },
    ]);
    expect(errors).toHaveLength(1);
  });
  it("načte JSON pole a při stejném id nechá poslední záznam", () => {
    const json = JSON.stringify([
      { id: "a", store: "Billa", item: "vejce", pack: 10, price: 29.9, from: "2026-12-14", to: "2026-12-20" },
      { id: "a", store: "Billa", item: "vejce", pack: 10, price: 27.9, from: "2026-12-14", to: "2026-12-20" },
    ]);
    const { rows, errors } = parseDealsImport(json, "import");
    expect(errors).toEqual([]);
    expect(rows).toHaveLength(1);
    expect(rows[0]?.price).toBe(27.9);
    expect(rows[0]?.name).toBe("Vejce");
  });
});

describe("deník", () => {
  it("klepnutí přepíná nic → snědeno → jinak → nic", async () => {
    const { nextStatus } = await import("@/lib/diary");
    expect(nextStatus(null)).toBe("ate");
    expect(nextStatus("ate")).toBe("skipped");
    expect(nextStatus("skipped")).toBe(null);
  });
  it("procento podle plánu počítá jen označená jídla", async () => {
    const { planPct } = await import("@/lib/diary");
    const row = (slot: string, status: string | null) => ({ id: slot, plan_id: "p", day: 0, slot, status, water: 0, extra_kcal: 0 });
    expect(planPct([])).toBe(null);
    expect(planPct([row("breakfast", "ate"), row("lunch", "ate"), row("dinner", "skipped"), row("day", null)])).toBe(67);
  });
});


describe("zdroj akcí z letáků", () => {
  it("prázdná adresa znamená výchozí akce z letáků", async () => {
    const { dealsSourceUrl, DEFAULT_DEALS_URL } = await import("@/lib/app-settings");
    expect(DEFAULT_DEALS_URL).toBe(
      "https://raw.githubusercontent.com/amemeit-stack/screenshot-exact-match/main/public/akce.json",
    );
    expect(dealsSourceUrl("")).toBe(DEFAULT_DEALS_URL);
    expect(dealsSourceUrl("   ")).toBe(DEFAULT_DEALS_URL);
    expect(dealsSourceUrl(undefined)).toBe(DEFAULT_DEALS_URL);
  });

  it("vlastní adresa domácnosti má přednost", async () => {
    const { dealsSourceUrl } = await import("@/lib/app-settings");
    expect(dealsSourceUrl(" https://example.com/akce.csv ")).toBe("https://example.com/akce.csv");
  });

  it("domácnost bez nastavení projde úvodním nastavením", async () => {
    const { hasSetup, defaultSettings } = await import("@/lib/app-settings");
    expect(hasSetup({})).toBe(false);
    expect(hasSetup(defaultSettings("2026-12-17"))).toBe(true);
  });
});

describe("heslo", () => {
  it("musí mít aspoň 8 znaků", async () => {
    const { MIN_PASSWORD, passwordTooShort } = await import("@/lib/password");
    expect(MIN_PASSWORD).toBe(8);
    expect(passwordTooShort("1234567")).toBe(true);
    expect(passwordTooShort("12345678")).toBe(false);
  });
});
