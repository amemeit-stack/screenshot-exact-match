import { useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";

import { useApp } from "@/components/app-data";
import { FreezerBox } from "@/components/freezer-box";
import { Card, Chip, Pill, Screen, fieldCls } from "@/components/shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";
import { ALL_STORES } from "@/lib/app-settings";
import { dealStatus, dealsInStores, parseDealsImport, toDeal, type DealRow } from "@/lib/deals";
import { amount, fmtDate, price } from "@/lib/format";
import { pageHead } from "@/lib/head";
import { ITEMS, addDays, discount } from "@/lib/planner";
import { dealsQuery } from "@/lib/queries";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/akce")({
  validateSearch: (s: Record<string, unknown>): { store?: string } => {
    const v = s["store"];
    return typeof v === "string" && v ? { store: v } : {};
  },
  head: () => pageHead("Akce", "Akce z letáků, které se hodí do jídelníčku."),
  component: DealsPage,
});

const ITEM_OPTIONS = Object.values(ITEMS).sort((a, b) => a.name.localeCompare(b.name, "cs"));

function DealsPage() {
  const { dealRows, settings, today } = useApp();
  const search = Route.useSearch();
  const [showAll, setShowAll] = useState(false);
  const navigate = Route.useNavigate();
  const qc = useQueryClient();

  // Jen obchody zaškrtnuté v Profilu; ostatní až po „Zobrazit i ostatní obchody“ (neukládá se).
  const shown = dealsInStores(dealRows, settings.stores, showAll);
  const stores = showAll ? [...new Set([...settings.stores, ...dealRows.map((d) => d.store)])] : settings.stores;
  const store = search.store && stores.includes(search.store) ? search.store : undefined;
  const hidden = dealRows.length - dealsInStores(dealRows, settings.stores).length;
  const rank = { live: 0, upcoming: 1, ended: 2 } as const;
  const list = shown
    .filter((d) => !store || d.store === store)
    .map((d) => ({ d, status: dealStatus(d, today) }))
    .sort((a, b) => rank[a.status] - rank[b.status] || a.d.to.localeCompare(b.d.to) || a.d.id.localeCompare(b.d.id));

  const save = async (rows: DealRow[]) => {
    let { error } = await supabase.from("deals").upsert(rows, { onConflict: "id" });
    // Akci jiné domácnosti nelze přepsat: přidáme jen ty, které ještě neexistují.
    if (error?.code === "42501") {
      ({ error } = await supabase.from("deals").upsert(rows, { onConflict: "id", ignoreDuplicates: true }));
    }
    if (error) throw error;
    await qc.invalidateQueries({ queryKey: dealsQuery().queryKey });
  };

  return (
    <Screen title="Akce" header={<p className="mt-1 text-sm font-semibold opacity-90">Z letáků, společné pro všechny</p>}>
      <FreezerBox />

      <div className="flex flex-wrap gap-2" role="group" aria-label="Filtr podle obchodu">
        <Chip active={!store} onClick={() => void navigate({ to: ".", search: {} })}>
          Vše
        </Chip>
        {stores.map((s) => (
          <Chip key={s} active={store === s} onClick={() => void navigate({ to: ".", search: { store: s } })}>
            {s}
          </Chip>
        ))}
      </div>
      {hidden > 0 ? (
        <button
          type="button"
          className="-my-2 min-h-11 self-start text-sm font-bold text-primary underline"
          onClick={() => setShowAll((v) => !v)}
        >
          {showAll ? "Zobrazit jen moje obchody" : "Zobrazit i ostatní obchody"}
        </button>
      ) : null}

      {list.length === 0 ? (
        <Card>
          <p className="text-sm text-muted-foreground">
            {shown.length === 0 && !showAll
              ? "Ve tvých obchodech teď nejsou žádné akce. Obchody změníš v Profilu."
              : "Zatím tu žádné akce nejsou. Přidej je z letáku, naimportuj, nebo v Profilu vyplň adresu tabulky s akcemi."}
          </p>
        </Card>
      ) : (
        <Card className="p-0">
          <ul className="divide-y divide-border">
            {list.map(({ d, status }) => {
              const item = ITEMS[d.item];
              const pct = item ? discount(toDeal(d)) : null;
              return (
                <li key={d.id} className={cn("grid grid-cols-[minmax(0,1fr)_auto] gap-3 px-4 py-3", status === "ended" && "opacity-55")}>
                  <div className="min-w-0">
                    <div className="text-sm font-bold">{d.name}</div>
                    <div className="text-xs text-muted-foreground">
                      {d.store} · {amount(d.pack, item?.unit ?? "")} · {fmtDate(d.from)} – {fmtDate(d.to)}
                    </div>
                    {d.note ? <div className="text-xs text-muted-foreground">{d.note}</div> : null}
                    <div className="mt-1 flex gap-1 empty:hidden">
                      {status === "upcoming" ? <Pill tone="green">začíná {fmtDate(d.from)}</Pill> : null}
                      {status === "ended" ? <Pill>skončila</Pill> : null}
                    </div>
                  </div>
                  <div className="flex flex-col items-end gap-1">
                    <span className="text-sm font-extrabold">{price(d.price)}</span>
                    {pct !== null && pct > 0 ? <Pill tone="tomato">−{pct} %</Pill> : null}
                  </div>
                </li>
              );
            })}
          </ul>
        </Card>
      )}

      <AddDeal stores={[...new Set([...settings.stores, ...ALL_STORES, ...dealRows.map((d) => d.store)])]} today={today} onSave={save} />
      <ImportDeals onSave={save} />
    </Screen>
  );
}

function AddDeal({ stores, today, onSave }: { stores: string[]; today: string; onSave: (rows: DealRow[]) => Promise<void> }) {
  const first = ITEM_OPTIONS[0];
  const [storeV, setStoreV] = useState(stores[0] ?? "");
  const [item, setItem] = useState(first?.id ?? "");
  const [name, setName] = useState("");
  const [priceV, setPriceV] = useState("");
  const [pack, setPack] = useState(String(first?.pack ?? ""));
  const [from, setFrom] = useState(today);
  const [to, setTo] = useState(addDays(today, 6));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const unit = ITEMS[item]?.unit ?? "";

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    const p = Number(priceV.replace(",", "."));
    const k = Number(pack.replace(",", "."));
    if (!(p > 0) || !(k > 0)) return setError("Cena i balení musí být číslo větší než 0.");
    if (to < from) return setError("Konec akce je před začátkem.");
    setBusy(true);
    try {
      await onSave([
        {
          id: `rucne-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
          store: storeV,
          item,
          name: name.trim() || ITEMS[item]?.name || item,
          pack: k,
          price: p,
          from,
          to,
          note: null,
          src: "rucne",
        },
      ]);
      setName("");
      setPriceV("");
      toast.success("Akce je přidaná.");
    } catch (err) {
      console.error(err);
      setError("Akci se nepodařilo uložit.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card>
      <h2 className="text-lg font-extrabold">Přidat akci z letáku</h2>
      <form onSubmit={submit} className="mt-3 grid grid-cols-2 gap-3">
        <div>
          <label htmlFor="deal-store" className="text-sm font-semibold">Obchod</label>
          <select id="deal-store" className={cn(fieldCls, "mt-1")} value={storeV} onChange={(e) => setStoreV(e.target.value)}>
            {stores.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="deal-item" className="text-sm font-semibold">Potravina</label>
          <select
            id="deal-item"
            className={cn(fieldCls, "mt-1")}
            value={item}
            onChange={(e) => {
              setItem(e.target.value);
              setPack(String(ITEMS[e.target.value]?.pack ?? ""));
            }}
          >
            {ITEM_OPTIONS.map((i) => (
              <option key={i.id} value={i.id}>{i.name}</option>
            ))}
          </select>
        </div>
        <div className="col-span-2">
          <label htmlFor="deal-name" className="text-sm font-semibold">Název z letáku</label>
          <Input id="deal-name" className="mt-1 h-11 rounded-xl" value={name} onChange={(e) => setName(e.target.value)} placeholder={ITEMS[item]?.name ?? ""} />
        </div>
        <div>
          <label htmlFor="deal-price" className="text-sm font-semibold">Cena (Kč)</label>
          <Input id="deal-price" className="mt-1 h-11 rounded-xl" inputMode="decimal" required value={priceV} onChange={(e) => setPriceV(e.target.value)} />
        </div>
        <div>
          <label htmlFor="deal-pack" className="text-sm font-semibold">Balení ({unit})</label>
          <Input id="deal-pack" className="mt-1 h-11 rounded-xl" inputMode="decimal" required value={pack} onChange={(e) => setPack(e.target.value)} />
        </div>
        <div>
          <label htmlFor="deal-from" className="text-sm font-semibold">Od</label>
          <Input id="deal-from" type="date" className="mt-1 h-11 rounded-xl" required value={from} onChange={(e) => setFrom(e.target.value)} />
        </div>
        <div>
          <label htmlFor="deal-to" className="text-sm font-semibold">Do</label>
          <Input id="deal-to" type="date" className="mt-1 h-11 rounded-xl" required value={to} onChange={(e) => setTo(e.target.value)} />
        </div>
        {error ? (
          <p role="alert" className="col-span-2 text-sm font-semibold text-destructive">{error}</p>
        ) : null}
        <Button type="submit" variant="cta" size="touch" className="col-span-2" disabled={busy}>
          {busy ? "Ukládám…" : "Přidat akci"}
        </Button>
      </form>
    </Card>
  );
}

function ImportDeals({ onSave }: { onSave: (rows: DealRow[]) => Promise<void> }) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ ok: number; errors: string[] } | null>(null);

  const run = async () => {
    setBusy(true);
    setResult(null);
    try {
      const { rows, errors } = parseDealsImport(text, "import");
      if (rows.length) {
        await onSave(rows);
        setText("");
      }
      setResult({ ok: rows.length, errors });
    } catch (e) {
      console.error(e);
      setResult({ ok: 0, errors: ["Akce se nepodařilo uložit."] });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card>
      <h2 className="text-lg font-extrabold">Import akcí</h2>
      <label htmlFor="deal-import" className="mt-1 block text-sm text-muted-foreground">
        Vlož JSON pole akcí nebo CSV se sloupci id,store,item,name,pack,price,from,to,note.
      </label>
      <Textarea id="deal-import" className="mt-2 min-h-32 rounded-xl font-mono text-sm" value={text} onChange={(e) => setText(e.target.value)} />
      <Button variant="default" size="touch" className="mt-3 w-full" disabled={busy || !text.trim()} onClick={() => void run()}>
        {busy ? "Importuji…" : "Importovat"}
      </Button>
      {result ? (
        <div role="status" className="mt-3 text-sm">
          <p className="font-bold">Naimportováno akcí: {result.ok}</p>
          {result.errors.slice(0, 5).map((e) => (
            <p key={e} className="text-destructive">{e}</p>
          ))}
          {result.errors.length > 5 ? <p className="text-muted-foreground">…a dalších {result.errors.length - 5} chyb.</p> : null}
        </div>
      ) : null}
    </Card>
  );
}
