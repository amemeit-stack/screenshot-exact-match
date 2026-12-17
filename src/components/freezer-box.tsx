import { Link } from "@tanstack/react-router";
import { Snowflake } from "lucide-react";

import { useApp } from "@/components/app-data";
import { Pill } from "@/components/shell";
import { fmtDate, price } from "@/lib/format";
import { discount, freezerDeals } from "@/lib/planner";

export function FreezerBox({ max, withLink }: { max?: number; withLink?: boolean }) {
  const { deals, settings, today } = useApp();
  const all = freezerDeals(deals, settings, today);
  const list = max ? all.slice(0, max) : all;
  if (!list.length) return null;
  return (
    <section className="rounded-2xl border border-primary/30 bg-secondary p-4">
      <h2 className="flex items-center gap-2 text-base font-extrabold text-secondary-foreground">
        <Snowflake className="size-5" aria-hidden /> Vyplatí se do mražáku
      </h2>
      <ul className="mt-2 space-y-2">
        {list.map((d) => (
          <li key={d.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
            <div className="min-w-0">
              <div className="truncate text-sm font-bold">{d.name}</div>
              <div className="text-xs text-muted-foreground">
                {d.store} · do {fmtDate(d.to)}
              </div>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-sm font-bold">{price(d.price)}</span>
              <Pill tone="tomato">−{discount(d)} %</Pill>
            </div>
          </li>
        ))}
      </ul>
      {withLink ? (
        <Link to="/akce" className="mt-2 inline-flex min-h-11 items-center text-sm font-bold text-primary underline">
          Všechny akce
        </Link>
      ) : null}
    </section>
  );
}
