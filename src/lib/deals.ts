import { ITEMS, type Deal } from "./planner";

export interface DealRow {
  id: string;
  store: string;
  item: string;
  name: string;
  pack: number;
  price: number;
  from: string;
  to: string;
  note: string | null;
  src: string | null;
}

export function toDeal(r: DealRow): Deal {
  const d: Deal = {
    id: r.id,
    store: r.store,
    item: r.item,
    name: r.name,
    pack: Number(r.pack),
    price: Number(r.price),
    from: r.from,
    to: r.to,
  };
  if (r.note) d.note = r.note;
  return d;
}

/** Akce z obchodů, kde domácnost nakupuje; s `all` i z ostatních. */
export function dealsInStores<T extends { store: string }>(rows: T[], stores: string[], all = false): T[] {
  return all ? rows : rows.filter((d) => stores.includes(d.store));
}

/** Přidá nebo odebere obchod; poslední obchod odebrat nejde (vrátí null). */
export function toggleStoreList(stores: string[], s: string): string[] | null {
  if (!stores.includes(s)) return [...stores, s];
  const next = stores.filter((x) => x !== s);
  return next.length ? next : null;
}

export type DealStatus = "upcoming" | "live" | "ended";

export function dealStatus(d: { from: string; to: string }, today: string): DealStatus {
  if (d.from > today) return "upcoming";
  if (d.to < today) return "ended";
  return "live";
}

/** Jednoduchý CSV parser (uvozovky, oddělovač , nebo ;). */
export function parseCsv(text: string): string[][] {
  const clean = text.replace(/^\uFEFF/, "");
  const firstLine = clean.split(/\r?\n/, 1)[0] ?? "";
  const sep = firstLine.split(";").length > firstLine.split(",").length ? ";" : ",";
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if (quoted) {
      if (ch === '"') {
        if (clean[i + 1] === '"') {
          cell += '"';
          i++;
        } else quoted = false;
      } else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === sep) {
      row.push(cell);
      cell = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && clean[i + 1] === "\n") i++;
      row.push(cell);
      cell = "";
      rows.push(row);
      row = [];
    } else cell += ch;
  }
  if (cell !== "" || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows.filter((r) => r.some((c) => c.trim() !== ""));
}

function toNumber(v: unknown): number {
  if (typeof v === "number") return v;
  return Number(
    String(v ?? "")
      .replace(/\s/g, "")
      .replace(",", "."),
  );
}

function toIsoDate(v: unknown): string | null {
  const s = String(v ?? "").trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const m = /^(\d{1,2})\.\s*(\d{1,2})\.\s*(\d{4})$/.exec(s);
  if (m) return `${m[3]}-${String(m[2]).padStart(2, "0")}-${String(m[1]).padStart(2, "0")}`;
  return null;
}

function toRow(o: Record<string, unknown>, src: string, label: string): DealRow | string {
  const str = (k: string) => String(o[k] ?? "").trim();
  const id = str("id");
  const store = str("store");
  const item = str("item");
  const pack = toNumber(o["pack"]);
  const priceV = toNumber(o["price"]);
  const from = toIsoDate(o["from"]);
  const to = toIsoDate(o["to"]);
  if (!id) return `${label}: chybí id`;
  if (!store) return `${label}: chybí obchod`;
  if (!item) return `${label}: chybí potravina`;
  if (!(pack > 0)) return `${label}: balení musí být číslo větší než 0`;
  if (!(priceV > 0)) return `${label}: cena musí být číslo větší než 0`;
  if (!from || !to) return `${label}: datum musí být ve tvaru RRRR-MM-DD`;
  if (to < from) return `${label}: konec akce je před začátkem`;
  const note = str("note");
  return {
    id,
    store,
    item,
    name: str("name") || ITEMS[item]?.name || item,
    pack,
    price: priceV,
    from,
    to,
    note: note || null,
    src: str("src") || src,
  };
}

/** Import akcí z JSON pole nebo z CSV se sloupci id,store,item,name,pack,price,from,to,note. */
export function parseDealsImport(text: string, src: string): { rows: DealRow[]; errors: string[] } {
  const t = text.trim();
  const errors: string[] = [];
  const objects: Record<string, unknown>[] = [];
  if (!t) return { rows: [], errors: ["Nic k importu."] };
  if (t.startsWith("[") || t.startsWith("{")) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(t);
    } catch {
      return { rows: [], errors: ["JSON se nepodařilo přečíst."] };
    }
    const arr = Array.isArray(parsed)
      ? parsed
      : parsed && typeof parsed === "object" && Array.isArray((parsed as { deals?: unknown }).deals)
        ? ((parsed as { deals: unknown[] }).deals)
        : null;
    if (!arr) return { rows: [], errors: ["Čekám JSON pole akcí."] };
    for (const x of arr) if (x && typeof x === "object") objects.push(x as Record<string, unknown>);
  } else {
    const rows = parseCsv(t);
    const header = (rows[0] ?? []).map((h) => h.trim().toLowerCase());
    for (const need of ["id", "store", "item", "pack", "price", "from", "to"]) {
      if (!header.includes(need)) return { rows: [], errors: [`V CSV chybí sloupec „${need}“.`] };
    }
    for (const r of rows.slice(1)) {
      const o: Record<string, unknown> = {};
      header.forEach((h, i) => {
        o[h] = r[i] ?? "";
      });
      objects.push(o);
    }
  }
  const byId = new Map<string, DealRow>();
  objects.forEach((o, i) => {
    const res = toRow(o, src, `Řádek ${i + 1}`);
    if (typeof res === "string") errors.push(res);
    else byId.set(res.id, res);
  });
  return { rows: [...byId.values()], errors };
}
