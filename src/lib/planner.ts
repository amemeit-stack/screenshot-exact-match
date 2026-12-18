// @ts-nocheck -- dodaný soubor: logika se nemění; přísná kontrola typů je tu vypnutá, aby šel použít beze změn.
// planner.ts – logika jídelníčku a nákupu (převedeno z appky Týden na talíři)
// Vlož jako src/lib/planner.ts. Čisté funkce bez UI, data bere z catalog.json.
import catalog from "@/data/catalog.json";
export type Unit = "g" | "ml" | "ks";
export interface Item { id: string; name: string; unit: Unit; pack: number; price: number; category: string }
export interface Recipe {
  id: string; type: "breakfast" | "grab" | "main" | "treat"; batch: string | null; asian: boolean;
  notPackable: boolean; name: string; kcal: number; protein: number; vegPortions: number;
  flags: string; ingredients: Record<string, number>; steps: string;
  czech?: boolean; czechOnly?: boolean; porridge?: boolean;
}
export interface Deal { id: string; store: string; item: string; name?: string; pack: number; price: number; from: string; to: string; note?: string }
export type Goal = "tone" | "lose" | "keep" | "gain";
export interface Person { name: string; sex: "f" | "m"; age: number; height: number; weight: number; activity: number; goal: Goal; extraKcal?: number }
export interface Settings {
  people: Person[]; monthlyBudget: number; shopDate: string; shopTime: string;
  stores: string[]; diet: "all" | "pesc" | "veg"; noLactose: boolean; noGluten: boolean;
  avoid: string; asian: boolean; treat: boolean;
  // Chutě (volitelné): kuchyně 0 = málokdy, 1 = občas, 2 = často; snídaně fit (kaše, jogurty), mix, classic (pečivo, vajíčka).
  // Bez nich se plán skládá jako dřív (asian = často asijská, česká jen základní jídla).
  asianLevel?: Level; czechLevel?: Level; breakfast?: "fit" | "mix" | "classic";
}
export type Level = 0 | 1 | 2;
export const asianLevel = (s: Settings): Level => s.asianLevel ?? (s.asian ? 2 : 1);
export const czechLevel = (s: Settings): Level => s.czechLevel ?? 0;
export type Slot = "breakfast" | "grab" | "lunch" | "dinner";
export interface Day { breakfast: string; grab: string; lunch: string; dinner: string; lunchBatch?: number; dinnerBatch?: number; lunchCook?: boolean; dinnerCook?: boolean; treat?: boolean }
export interface Plan { start: string; days: Day[]; k: number[] }
export const ITEMS: Record<string, Item> = Object.fromEntries((catalog.items as unknown as Item[]).map(i => [i.id, i]));
export const RECIPES: Recipe[] = catalog.recipes as unknown as Recipe[];
export const RM: Record<string, Recipe> = Object.fromEntries(RECIPES.map(r => [r.id, r]));
export const BATCHES: Record<string, Recipe[]> = {};
for (const r of RECIPES) if (r.batch) (BATCHES[r.batch] ||= []).push(r);
export const SLOTS: [Slot, string][] = [["breakfast", "Snídaně"], ["grab", "Do ruky"], ["lunch", "Oběd s sebou"], ["dinner", "Večeře"]];
const SHARE: Record<Slot, number> = { breakfast: .27, grab: .08, lunch: .35, dinner: .3 };
// trvanlivé zásoby: do týdenního rozpočtu se počítá jen spotřeba
const DURABLE = new Set(["vlocky", "ryze", "testo", "nudle", "cocka", "fazole", "rajkon", "kokos", "mouka", "mandle", "arasid", "wokmix", "spenat", "ovoce", "losos", "tunak"]);
// přílohy: kdo se rýsuje / hubne, dostane jich 70 %, kdo nabírá 120 %
export const CARB_KCAL: Record<string, number> = { ryze: 3.6, testo: 3.6, nudle: 3.6, vlocky: 3.7, chleb: 2.4, kvasak: 2.5, brambory: .8, tortilla: 180, bulky: 250, mouka: 3.5, rohliky: 130, knedlik: 2.3 };
const MEAT = ["kure", "stehna", "mlete", "hovezi", "vepro", "kapr", "losos", "tunak", "gulas", "uzene", "klobasa", "parky"];
export const FREEZABLE = new Set(["kure", "stehna", "mlete", "hovezi", "vepro", "kapr", "losos", "sunka", "eidam", "chleb", "kvasak", "bulky", "tortilla", "wokmix", "spenat", "ovoce", "parky", "klobasa", "uzene", "gulas", "knedlik", "rohliky", "maslo"]);
// ---------- datumy (vždy lokální, ne UTC)
export const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
export const parseD = (s: string) => { const [a, b, c] = s.split("-").map(Number); return new Date(a, b - 1, c) };
export const addDays = (s: string, n: number) => { const d = parseD(s); d.setDate(d.getDate() + n); return iso(d) };
export const weeklyBudget = (s: Settings) => Math.round(s.monthlyBudget * 12 / 52);
// ---------- cíle
export function target(p: Person) {
  const bmr = 10 * p.weight + 6.25 * p.height - 5 * p.age + (p.sex === "f" ? -161 : 5);
  const f = p.goal === "lose" ? .85 : p.goal === "tone" ? .9 : p.goal === "gain" ? 1.1 : 1;
  // extraKcal: co člověk denně vypije nebo sní mimo plán (kafíčka…), odečte se od cíle
  return { kcal: Math.round((bmr * p.activity * f - Math.max(0, Math.min(800, p.extraKcal || 0))) / 10) * 10, protein: Math.round(p.weight * (p.goal === "lose" || p.goal === "tone" ? 1.8 : p.goal === "gain" ? 2 : 1.5)) };
}
export const carbFactor = (p: Person) => p.goal === "tone" || p.goal === "lose" ? .7 : p.goal === "gain" ? 1.2 : 1;
const carbKcal = (r: Recipe) => Object.keys(r.ingredients).reduce((a, k) => a + (CARB_KCAL[k] ? CARB_KCAL[k] * r.ingredients[k] : 0), 0);
export const recipeKcal = (r: Recipe, p: Person) => r.kcal - carbKcal(r) * (1 - carbFactor(p));
const share = () => Object.values(SHARE).reduce((a, b) => a + b, 0);
export function allowed(r: Recipe, s: Settings) {
  if (s.diet === "veg" && /[mf]/.test(r.flags)) return false;
  if (s.diet === "pesc" && r.flags.includes("m")) return false;
  if (s.noLactose && r.flags.includes("l")) return false;
  if (s.noGluten && r.flags.includes("g")) return false;
  if (r.czechOnly) {
    const light = r.type === "breakfast" || r.type === "grab";
    if (!(czechLevel(s) >= 1 || (light && (s.breakfast === "mix" || s.breakfast === "classic")))) return false;
  }
  if (r.porridge && s.breakfast === "classic") return false;
  const avoid = s.avoid.toLowerCase().split(",").map(x => x.trim()).filter(Boolean);
  const text = (r.name + " " + Object.keys(r.ingredients).map(k => ITEMS[k].name).join(" ")).toLowerCase();
  return !avoid.some(w => text.includes(w));
}
// ---------- ceny
export interface Best { store: string; pack: number; price: number; reg: number; deal: Deal | null }
export const isLive = (d: Deal, day: string) => d.from <= day && day <= d.to;
export const discount = (d: Deal) => Math.round((1 - d.price / d.pack / (ITEMS[d.item].price / ITEMS[d.item].pack)) * 100);
export function bestPrices(deals: Deal[], s: Settings): Record<string, Best> {
  const m: Record<string, Best> = {};
  for (const k in ITEMS) { const it = ITEMS[k]; m[k] = { store: "", pack: it.pack, price: it.price, reg: it.price / it.pack, deal: null } }
  for (const d of deals) {
    if (!ITEMS[d.item] || !s.stores.includes(d.store) || !isLive(d, s.shopDate)) continue;
    const b = m[d.item];
    if (d.price / d.pack < b.price / b.pack) Object.assign(b, { store: d.store, pack: d.pack, price: d.price, deal: d });
  }
  return m;
}
const mult = (plan: Plan, s: Settings, k: string) => plan.k.reduce((a, x, i) => a + x * (CARB_KCAL[k] ? carbFactor(s.people[i]) : 1), 0);
export interface ShopRow { item: string; need: number; packs: number; best: Best; cost: number; use: number; save: number }
export function shoppingList(plan: Plan, bm: Record<string, Best>, s: Settings, have: Record<string, boolean> = {}) {
  const need: Record<string, number> = {};
  for (const day of plan.days) for (const [slot] of SLOTS) {
    const r = RM[day[slot]]; if (!r) continue;
    for (const k in r.ingredients) need[k] = (need[k] || 0) + r.ingredients[k] * mult(plan, s, k);
  }
  const rows: ShopRow[] = Object.keys(need).map(k => {
    const b = bm[k], n = Math.max(1, Math.ceil(need[k] / b.pack - .08));
    return { item: k, need: need[k], packs: n, best: b, cost: n * b.price, use: DURABLE.has(k) ? Math.min(n, need[k] / b.pack) * b.price : n * b.price, save: b.deal ? n * b.pack * b.reg - n * b.price : 0 };
  });
  let week = 0, pay = 0, save = 0;
  for (const r of rows) if (!have[r.item]) { week += r.use; pay += r.cost; save += r.save }
  return { rows, week, pay, save };
}
function recipeCost(r: Recipe, bm: Record<string, Best>) {
  let a = 0, b = 0;
  for (const k in r.ingredients) { a += r.ingredients[k] / bm[k].pack * bm[k].price; b += r.ingredients[k] * bm[k].reg }
  return { cost: a, dealShare: b ? (b - a) / b : 0 };
}
export function dayTotals(day: Day, k: number, p: Person) {
  let kcal = 0, protein = 0, veg = 0;
  for (const [slot] of SLOTS) { const r = RM[day[slot]]; if (r) { kcal += recipeKcal(r, p) * k; protein += r.protein * k; veg += r.vegPortions } }
  return { kcal, protein, veg };
}
// Váha receptu podle chutí domácnosti (vyváženost dál hlídá skóre kalorií, bílkovin a zeleniny).
const LEVEL_W = [.25, 1, 3];
function taste(r: Recipe, s: Settings) {
  let w = 1;
  if (r.asian) w *= LEVEL_W[asianLevel(s)];
  if (r.czech && czechLevel(s) === 2) w *= 3;
  if (r.type === "breakfast") {
    if (s.breakfast === "fit" && r.porridge) w *= 2.5;
    if (s.breakfast === "classic" && r.czech) w *= 2.5;
    if (s.breakfast === "mix" && r.czech) w *= 1.5;
  }
  return w;
}
// ---------- generátor týdne
// Snídaně a "do ruky": každá nejvýš 1× týdně (když je z čeho vybírat), nikdy dva dny po sobě.
// Oběd + večeře: várky na 2 dny (4 jídla), obměny se střídají; polévky jen k večeři.
// Max 1 várka bez masa týdně. V sobotu večer jídlo "na zaprasení". Preferuje akce, asijská jídla a sdílené suroviny.
function buildWeek(bm: Record<string, Best>, s: Settings): Day[] {
  const days = [...Array(7)].map(() => ({} as Day));
  const used: Record<string, 1> = {}, cnt: Record<string, number> = {};
  const W = (r: Recipe) => {
    const ks = Object.keys(r.ingredients), u = ks.filter(k => used[k]).length / ks.length, c = recipeCost(r, bm);
    return taste(r, s) * (1 + 3 * c.dealShare) * Math.pow(.15 + u, 3) / Math.max(.3, c.cost / 30);
  };
  const roulette = <T,>(c: T[], w: number[]) => { let x = Math.random() * w.reduce((a, b) => a + b, 0), i = 0; while (x > w[i] && i < c.length - 1) { x -= w[i]; i++ } return c[i] };
  const take = (r: Recipe) => { for (const k in r.ingredients) used[k] = 1; return r.id };
  const pick = (type: Recipe["type"], prev?: string) => {
    let c = RECIPES.filter(r => r.type === type && allowed(r, s)); if (!c.length) c = RECIPES.filter(r => r.type === type);
    // každá snídaně a svačina nejvýš 1× týdně (když jich je dost), jinak max 2× a ne dva dny po sobě
    let c2 = c.filter(r => !cnt[r.id] && r.id !== prev); if (!c2.length) c2 = c.filter(r => (cnt[r.id] || 0) < 2 && r.id !== prev); if (c2.length) c = c2;
    const r = roulette(c, c.map(W)); cnt[r.id] = (cnt[r.id] || 0) + 1; return take(r);
  };
  let td = [...Array(7).keys()].find(d => parseD(addDays(s.shopDate, d)).getDay() === 6); if (td == null) td = 5;
  const slots: [number, "lunch" | "dinner"][] = [];
  for (let d = 0; d < 7; d++) {
    days[d].breakfast = pick("breakfast", d ? days[d - 1].breakfast : undefined);
    days[d].grab = pick("grab", d ? days[d - 1].grab : undefined);
    slots.push([d, "lunch"]);
    if (s.treat && d === td) { days[d].dinner = pick("treat"); days[d].treat = true } else slots.push([d, "dinner"]);
  }
  const meaty = (b: string) => MEAT.some(k => BATCHES[b][0].ingredients[k]);
  const usedB: Record<string, 1> = {}; let i = 0, bn = 0, veg = 0;
  while (i < slots.length) {
    let bs = Object.keys(BATCHES).filter(b => !usedB[b] && BATCHES[b].some(r => allowed(r, s)));
    if (s.diet === "all" && veg >= 1) { const m = bs.filter(meaty); if (m.length) bs = m }
    if (!bs.length) bs = Object.keys(BATCHES).filter(b => BATCHES[b].some(r => allowed(r, s)));
    if (!bs.length) bs = Object.keys(BATCHES);
    const b = roulette(bs, bs.map(b => { const v = BATCHES[b].filter(r => allowed(r, s)); const vv = v.length ? v : BATCHES[b]; return (s.diet === "all" && meaty(b) ? 2.5 : 1) * vv.reduce((a, r) => a + W(r), 0) / vv.length }));
    usedB[b] = 1; if (!meaty(b)) veg++;
    let vs = BATCHES[b].filter(r => allowed(r, s)); if (!vs.length) vs = BATCHES[b];
    let L = 4; const rest = slots.length - i - L; if (rest > 0 && rest <= 2) L += rest;
    for (let j = 0; j < L && i < slots.length; j++, i++) {
      const [d, slot] = slots[i]; let r = vs[j % vs.length];
      if (slot === "lunch" && r.notPackable) r = vs.find(x => !x.notPackable) || r;
      days[d][slot] = take(r);
      days[d][slot === "lunch" ? "lunchBatch" : "dinnerBatch"] = bn;
      if (j === 0) days[d][slot === "lunch" ? "lunchCook" : "dinnerCook"] = true;
    }
    bn++;
  }
  return days;
}
export function generatePlan(deals: Deal[], s: Settings, have: Record<string, boolean> = {}): Plan {
  const bm = bestPrices(deals, s), f = share();
  const T = s.people.map(p => { const t = target(p); return { kcal: t.kcal * f, protein: t.protein * f } });
  let best: Plan | null = null, bestScore = Infinity;
  for (let n = 0; n < 120; n++) {
    const days = buildWeek(bm, s);
    const k = T.map((t, i) => { const avg = days.reduce((a, d) => a + dayTotals(d, 1, s.people[i]).kcal, 0) / 7; return Math.min(2.4, Math.max(.6, Math.round(t.kcal / avg * 20) / 20)) });
    const plan: Plan = { start: s.shopDate, days, k };
    const sh = shoppingList(plan, bm, s, have);
    let sc = Math.max(0, sh.week - weeklyBudget(s)) * 6 + sh.week * .05;
    for (const d of days) T.forEach((t, i) => { const x = dayTotals(d, k[i], s.people[i]); sc += (Math.abs(x.kcal - t.kcal) / t.kcal * 150 + Math.max(0, t.protein - x.protein) / t.protein * 300 + Math.max(0, 5 - x.veg) * 8) / T.length });
    // chutě: mírně zvýhodní týdny s jídly, která domácnost má ráda (vyváženost má dál přednost)
    for (const d of days) for (const [slot] of SLOTS) { const r = RM[d[slot]]; if (r) sc -= Math.log(taste(r, s)) * 1.2 }
    if (sc < bestScore) { bestScore = sc; best = plan }
  }
  return best!;
}
// Výměna jídla: u hlavního jídla vymění celou várku, jinak jedno jídlo (ne stejné jako den před/po).
export function swapMeal(plan: Plan, d: number, slot: Slot, s: Settings, deals: Deal[]): Plan {
  const p: Plan = JSON.parse(JSON.stringify(plan)), days = p.days, cur = RM[days[d][slot]];
  const bKey = slot === "lunch" ? "lunchBatch" : slot === "dinner" ? "dinnerBatch" : null;
  if (cur.type === "main" && bKey && days[d][bKey] != null) {
    const bi = days[d][bKey]; const sl: [number, "lunch" | "dinner"][] = [];
    for (let e = 0; e < 7; e++) for (const t of ["lunch", "dinner"] as const) if (days[e][t === "lunch" ? "lunchBatch" : "dinnerBatch"] === bi && RM[days[e][t]].type === "main") sl.push([e, t]);
    const inWeek = new Set(days.flatMap(x => [RM[x.lunch]?.batch, RM[x.dinner]?.batch]));
    let bs = Object.keys(BATCHES).filter(b => !inWeek.has(b) && BATCHES[b].some(r => allowed(r, s)));
    if (!bs.length) bs = Object.keys(BATCHES).filter(b => b !== cur.batch && BATCHES[b].some(r => allowed(r, s)));
    if (!bs.length) bs = Object.keys(BATCHES).filter(b => b !== cur.batch);
    const b = bs[Math.floor(Math.random() * bs.length)], va = BATCHES[b].filter(r => allowed(r, s)), vs = va.length ? va : BATCHES[b];
    sl.forEach(([e, t], j) => { let r = vs[j % vs.length]; if (t === "lunch" && r.notPackable) r = vs.find(x => !x.notPackable) || r; days[e][t] = r.id });
    return p;
  }
  const near = new Set([d > 0 ? days[d - 1][slot] : "", d < 6 ? days[d + 1][slot] : ""]);
  let c = RECIPES.filter(r => r.type === cur.type && allowed(r, s) && r.id !== cur.id && !near.has(r.id));
  if (!c.length) return p;
  const bm = bestPrices(deals, s); c.sort((a, b) => recipeCost(a, bm).cost - recipeCost(b, bm).cost);
  days[d][slot] = c[Math.floor(Math.random() * Math.min(c.length, 6))].id;
  return p;
}
// Akce, které se vyplatí zamrazit (sleva aspoň 20 %).
export const freezerDeals = (deals: Deal[], s: Settings, today: string) =>
  deals.filter(d => ITEMS[d.item] && FREEZABLE.has(d.item) && d.to >= today && s.stores.includes(d.store) && discount(d) >= 20).sort((a, b) => discount(b) - discount(a));
// Nákup do kalendáře jako .ics soubor (otevře se v Kalendáři na iPhonu).
export function shoppingIcs(text: string, s: Settings, title: string) {
  const [h, m] = (s.shopTime || "17:00").split(":").map(Number);
  const dt = (hh: number) => s.shopDate.replace(/-/g, "") + "T" + String(hh).padStart(2, "0") + String(m).padStart(2, "0") + "00";
  const esc = (x: string) => x.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\n/g, "\\n");
  return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Tyden na talire//CZ", "BEGIN:VEVENT", "UID:" + Date.now() + "@tyden-na-talire",
    "DTSTAMP:" + new Date().toISOString().replace(/[-:]/g, "").slice(0, 15) + "Z", "DTSTART:" + dt(h), "DTEND:" + dt(Math.min(23, h + 1)),
    "SUMMARY:" + esc(title), "DESCRIPTION:" + esc(text), "BEGIN:VALARM", "TRIGGER:-PT60M", "ACTION:DISPLAY", "DESCRIPTION:Nákup", "END:VALARM", "END:VEVENT", "END:VCALENDAR"].join("\r\n");
}
