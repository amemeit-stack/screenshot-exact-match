import { Link, createFileRoute } from "@tanstack/react-router";
import { CalendarPlus, Copy } from "lucide-react";
import { useMemo } from "react";
import { toast } from "sonner";

import { useApp } from "@/components/app-data";
import { Card, Pill, Screen, Tile } from "@/components/shell";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { planFits, planSettings } from "@/lib/app-settings";
import { deliverFile } from "@/lib/download";
import { amount, fmtDate, kc, price } from "@/lib/format";
import { pageHead } from "@/lib/head";
import { ITEMS, bestPrices, discount, shoppingIcs, shoppingList, type ShopRow } from "@/lib/planner";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/nakup")({
  head: () => pageHead("Nákup", "Nákupní seznam podle obchodů a akcí."),
  component: ShoppingPage,
});

const ANYWHERE = "Kdekoli";

function rowName(r: ShopRow): string {
  return r.best.deal?.name || ITEMS[r.item]?.name || r.item;
}

function ShoppingPage() {
  const app = useApp();
  const { settings, current, deals } = app;
  const fits = current !== null && planFits(current.plan, settings);

  const data = useMemo(() => {
    if (!current || !fits) return null;
    const ps = planSettings(settings, current.plan);
    const list = shoppingList(current.plan, bestPrices(deals, ps), ps, current.have);
    const stores = new Map<string, Map<string, ShopRow[]>>();
    for (const r of list.rows) {
      const store = r.best.store || ANYWHERE;
      const cat = ITEMS[r.item]?.category ?? "Ostatní";
      const cats = stores.get(store) ?? new Map<string, ShopRow[]>();
      cats.set(cat, [...(cats.get(cat) ?? []), r]);
      stores.set(store, cats);
    }
    const order = [...stores.keys()].sort((a, b) =>
      a === ANYWHERE ? 1 : b === ANYWHERE ? -1 : a.localeCompare(b, "cs"),
    );
    return { list, stores, order, ps };
  }, [current, fits, settings, deals]);

  if (!current || !data) {
    return (
      <Screen title="Nákup">
        <Card>
          <p className="text-sm text-muted-foreground">Nákupní seznam vznikne z jídelníčku. Nejdřív ho sestav.</p>
          <Link to="/jidelnicek" className="mt-2 inline-flex min-h-11 items-center font-bold text-primary underline">
            Přejít na jídelníček
          </Link>
        </Card>
      </Screen>
    );
  }

  const { list, stores, order, ps } = data;
  const have = current.have;
  const bought = current.bought;

  const toggle = (field: "have" | "bought", item: string) => {
    const next = { ...current[field], [item]: !current[field][item] };
    app.patchPlan(current.id, { [field]: next }).catch(() => toast.error("Změnu se nepodařilo uložit."));
  };

  const listText = () => {
    const lines: string[] = [`Nákup na týden od ${fmtDate(current.start)}`];
    for (const store of order) {
      const rows = [...(stores.get(store)?.values() ?? [])].flat().filter((r) => !have[r.item]);
      if (!rows.length) continue;
      lines.push("", store);
      for (const r of rows) {
        const unit = ITEMS[r.item]?.unit ?? "";
        lines.push(`- ${rowName(r)}: ${r.packs}× ${amount(r.best.pack, unit)} (${price(r.cost)})`);
      }
    }
    lines.push("", `Celkem u pokladny: ${kc(list.pay)}`);
    return lines.join("\n");
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(listText());
      toast.success("Seznam je zkopírovaný.");
    } catch {
      toast.error("Seznam se nepodařilo zkopírovat.");
    }
  };

  const calendar = () => {
    const ics = shoppingIcs(listText(), ps, "Nákup na týden");
    void deliverFile(new Blob([ics], { type: "text/calendar;charset=utf-8" }), "nakup-na-tyden.ics");
  };

  return (
    <Screen title="Nákup" header={<p className="mt-1 text-sm font-semibold opacity-90">Týden od {fmtDate(current.start)}</p>}>
      <div className="grid grid-cols-2 gap-3">
        <Tile label="Zaplatíš u pokladny" value={kc(list.pay)} />
        <Tile label="Spotřebuješ tento týden" value={kc(list.week)} />
        <Tile label="Zůstane v zásobě" value={kc(Math.max(0, list.pay - list.week))} />
        <Tile label="Ušetříš v akcích" value={kc(list.save)} />
      </div>

      <div className="grid grid-cols-2 gap-3">
        <Button variant="outline" size="touch" className="px-3 text-sm" onClick={() => void copy()}>
          <Copy /> Zkopírovat seznam
        </Button>
        <Button variant="outline" size="touch" className="px-3 text-sm" onClick={calendar}>
          <CalendarPlus /> Přidat do kalendáře
        </Button>
      </div>

      {order.map((store) => (
        <Card key={store} className="p-0">
          <h2 className="px-4 pt-3 text-lg font-extrabold">{store}</h2>
          {[...(stores.get(store)?.entries() ?? [])].map(([cat, rows]) => (
            <div key={cat}>
              <h3 className="px-4 pt-3 pb-1 text-xs font-bold tracking-wide text-muted-foreground uppercase">{cat}</h3>
              <ul className="divide-y divide-border">
                {rows.map((r) => {
                  const unit = ITEMS[r.item]?.unit ?? "";
                  const deal = r.best.deal;
                  const home = Boolean(have[r.item]);
                  const id = `buy-${r.item}`;
                  return (
                    <li key={r.item} className={cn("px-4 py-3", home && "opacity-55")}>
                      <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-3">
                        <span className="flex size-11 items-center justify-center">
                          <Checkbox
                            id={id}
                            className="size-6"
                            checked={Boolean(bought[r.item])}
                            onCheckedChange={() => toggle("bought", r.item)}
                          />
                        </span>
                        <div className="min-w-0">
                          <label htmlFor={id} className={cn("block text-sm font-bold", bought[r.item] && "line-through")}>
                            {rowName(r)}
                          </label>
                          <div className="text-xs text-muted-foreground">
                            potřebuješ {amount(r.need, unit)} · {r.packs}× balení {amount(r.best.pack, unit)}
                          </div>
                          {deal ? (
                            <div className="mt-1 flex flex-wrap items-center gap-1">
                              <Pill tone="tomato">−{discount(deal)} %</Pill>
                              <span className="text-xs font-semibold text-muted-foreground">akce do {fmtDate(deal.to)}</span>
                            </div>
                          ) : null}
                        </div>
                        <div className={cn("pt-0.5 text-sm font-extrabold", home && "line-through")}>{price(r.cost)}</div>
                      </div>
                      <div className="mt-1 flex justify-end">
                        <button
                          type="button"
                          aria-pressed={home}
                          onClick={() => toggle("have", r.item)}
                          className={cn(
                            "min-h-11 rounded-full border px-4 text-sm font-bold",
                            home ? "border-primary bg-primary text-primary-foreground" : "border-border",
                          )}
                        >
                          Mám doma
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </Card>
      ))}
    </Screen>
  );
}
