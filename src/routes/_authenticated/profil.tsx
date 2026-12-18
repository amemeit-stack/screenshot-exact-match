import { useQueryClient } from "@tanstack/react-query";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { useApp, useGenerate } from "@/components/app-data";
import { Card, Chip, Screen, fieldCls } from "@/components/shell";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { supabase } from "@/integrations/supabase/client";
import {
  ACTIVITY_LABELS,
  ALL_STORES,
  DIET_LABELS,
  GOAL_LABELS,
  NEW_PERSON,
  type AppSettings,
} from "@/lib/app-settings";
import { kc } from "@/lib/format";
import { pageHead } from "@/lib/head";
import { asianLevel, czechLevel, target, weeklyBudget, type Goal, type Level, type Person, type Settings } from "@/lib/planner";
import { dealsQuery, householdQuery } from "@/lib/queries";
import { syncDeals } from "@/lib/sync-deals.functions";
import { cn } from "@/lib/utils";
import { ACTIVITIES, ACTIVITY_KEYS, WEEK_KEYS, WEEK_LABELS, type ActivityKey } from "@/lib/workout";
import { useWorkout } from "@/lib/workout-store";

export const Route = createFileRoute("/_authenticated/profil")({
  head: () => pageHead("Profil", "Lidé v domácnosti, rozpočet, obchody a co nejíme."),
  component: ProfilePage,
});

const inputCls = "mt-1 h-11 rounded-xl";

function ProfilePage() {
  const app = useApp();
  const gen = useGenerate();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const sync = useServerFn(syncDeals);
  const [draft, setDraft] = useState<AppSettings>(app.settings);
  const [formError, setFormError] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [joinCode, setJoinCode] = useState("");
  const [confirm, setConfirm] = useState<"join" | "leave" | null>(null);
  const [moving, setMoving] = useState(false);
  const [moveError, setMoveError] = useState<string | null>(null);

  const askJoin = () => {
    setMoveError(null);
    if (joinCode.trim().toUpperCase() === app.household.invite_code) return setMoveError("V téhle domácnosti už jsi.");
    setConfirm("join");
  };

  /** Přechod do jiné domácnosti nebo odchod do nové prázdné. */
  const move = async (kind: "join" | "leave") => {
    setConfirm(null);
    setMoving(true);
    setMoveError(null);
    try {
      const { error } =
        kind === "join"
          ? await supabase.rpc("join_household", { _code: joinCode })
          : await supabase.rpc("leave_household");
      if (error) {
        setMoveError(
          error.message.includes("invalid_code")
            ? "Tenhle kód neznáme. Zkontroluj ho prosím."
            : kind === "join"
              ? "Připojení se nepodařilo."
              : "Domácnost se nepodařilo opustit.",
        );
        return;
      }
      if (kind === "join") toast.success("Jsi v nové domácnosti.");
      await navigate({ to: "/jidelnicek" });
      await qc.invalidateQueries();
    } catch (e) {
      console.error(e);
      setMoveError(kind === "join" ? "Připojení se nepodařilo." : "Domácnost se nepodařilo opustit.");
    } finally {
      setMoving(false);
    }
  };

  const set = <K extends keyof AppSettings>(key: K, value: AppSettings[K]) => setDraft((d) => ({ ...d, [key]: value }));
  const setPerson = (i: number, patch: Partial<Person>) =>
    setDraft((d) => ({ ...d, people: d.people.map((p, j) => (j === i ? { ...p, ...patch } : p)) }));
  const num = (v: string) => Number(v.replace(",", ".")) || 0;
  const stores = [...new Set([...ALL_STORES, ...draft.stores])];

  const saveAndBuild = async () => {
    setFormError(null);
    if (draft.people.some((p) => !p.name.trim())) return setFormError("Každá osoba potřebuje jméno.");
    if (draft.people.some((p) => !(p.age > 0 && p.height > 0 && p.weight > 0))) {
      return setFormError("Vyplň prosím věk, výšku a váhu u každé osoby.");
    }
    if (!draft.stores.length) return setFormError("Vyber aspoň jeden obchod.");
    if (!(draft.monthlyBudget > 0)) return setFormError("Zadej měsíční rozpočet.");
    const ok = await gen.run({ ...draft, dealsSyncedAt: app.settings.dealsSyncedAt });
    if (ok) {
      toast.success("Uloženo, nový jídelníček je hotový.");
      await navigate({ to: "/jidelnicek" });
    }
  };

  const saveUrlAndSync = async () => {
    setSyncing(true);
    try {
      await app.saveSettings({ ...app.settings, dealsCsvUrl: draft.dealsCsvUrl.trim() });
      const r = await sync({ data: { force: true } });
      if (r.status === "ok") {
        toast.success(`Načteno akcí: ${r.count}${r.skipped ? `, přeskočeno řádků: ${r.skipped}` : ""}`);
        void qc.invalidateQueries({ queryKey: dealsQuery().queryKey });
        void qc.invalidateQueries({ queryKey: householdQuery(app.user.id).queryKey });
      } else if (r.status === "error") toast.error(r.message);
    } catch (e) {
      console.error(e);
      toast.error("Akce se nepodařilo načíst.");
    } finally {
      setSyncing(false);
    }
  };

  const signOut = async () => {
    await qc.cancelQueries();
    qc.clear();
    await supabase.auth.signOut();
    await navigate({ to: "/auth", replace: true });
  };

  const copyCode = async () => {
    try {
      await navigator.clipboard.writeText(app.household.invite_code);
      toast.success("Kód je zkopírovaný.");
    } catch {
      toast.error("Kód se nepodařilo zkopírovat.");
    }
  };

  return (
    <Screen title="Profil" header={<p className="mt-1 truncate text-sm font-semibold opacity-90">{app.user.email}</p>}>
      {draft.people.map((p, i) => {
        const t = target(p);
        return (
          <Card key={i}>
            <div className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-2">
              <div>
                <label htmlFor={`name-${i}`} className="text-sm font-semibold">Jméno</label>
                <Input id={`name-${i}`} className={inputCls} value={p.name} onChange={(e) => setPerson(i, { name: e.target.value })} />
              </div>
              <Button
                variant="ghost"
                size="iconTouch"
                aria-label={`Odebrat osobu ${p.name}`}
                disabled={draft.people.length <= 1}
                onClick={() => setDraft((d) => ({ ...d, people: d.people.filter((_, j) => j !== i) }))}
              >
                <Trash2 className="size-5!" />
              </Button>
            </div>
            <div className="mt-3 grid grid-cols-2 gap-3">
              <div className="col-span-2">
                <label htmlFor={`goal-${i}`} className="text-sm font-semibold">Cíl</label>
                <select id={`goal-${i}`} className={cn(fieldCls, "mt-1")} value={p.goal} onChange={(e) => setPerson(i, { goal: e.target.value as Goal })}>
                  {(Object.keys(GOAL_LABELS) as Goal[]).map((g) => (
                    <option key={g} value={g}>{GOAL_LABELS[g]}</option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor={`sex-${i}`} className="text-sm font-semibold">Pohlaví</label>
                <select id={`sex-${i}`} className={cn(fieldCls, "mt-1")} value={p.sex} onChange={(e) => setPerson(i, { sex: e.target.value as Person["sex"] })}>
                  <option value="f">Žena</option>
                  <option value="m">Muž</option>
                </select>
              </div>
              <div>
                <label htmlFor={`age-${i}`} className="text-sm font-semibold">Věk</label>
                <Input id={`age-${i}`} inputMode="numeric" className={inputCls} value={p.age || ""} onChange={(e) => setPerson(i, { age: num(e.target.value) })} />
              </div>
              <div>
                <label htmlFor={`height-${i}`} className="text-sm font-semibold">Výška (cm)</label>
                <Input id={`height-${i}`} inputMode="numeric" className={inputCls} value={p.height || ""} onChange={(e) => setPerson(i, { height: num(e.target.value) })} />
              </div>
              <div>
                <label htmlFor={`weight-${i}`} className="text-sm font-semibold">Váha (kg)</label>
                <Input id={`weight-${i}`} inputMode="decimal" className={inputCls} value={p.weight || ""} onChange={(e) => setPerson(i, { weight: num(e.target.value) })} />
              </div>
              <div className="col-span-2">
                <label htmlFor={`extra-${i}`} className="text-sm font-semibold">Navíc každý den mimo plán (kcal)</label>
                <Input
                  id={`extra-${i}`}
                  inputMode="numeric"
                  placeholder="např. 50 za kafíčka s mlékem"
                  className={inputCls}
                  value={p.extraKcal || ""}
                  onChange={(e) => setPerson(i, { extraKcal: num(e.target.value) })}
                />
              </div>
              <div className="col-span-2">
                <label htmlFor={`activity-${i}`} className="text-sm font-semibold">Aktivita</label>
                <select id={`activity-${i}`} className={cn(fieldCls, "mt-1")} value={p.activity} onChange={(e) => setPerson(i, { activity: Number(e.target.value) })}>
                  {ACTIVITY_LABELS.map(([v, label]) => (
                    <option key={v} value={v}>{label}</option>
                  ))}
                </select>
              </div>
            </div>
            <p className="mt-3 rounded-xl bg-secondary px-3 py-2 text-sm font-bold text-secondary-foreground">
              denně asi {t.kcal.toLocaleString("cs-CZ")} kcal a {t.protein} g bílkovin
            </p>
          </Card>
        );
      })}
      <Button variant="outline" size="touch" className="w-full" onClick={() => setDraft((d) => ({ ...d, people: [...d.people, { ...NEW_PERSON }] }))}>
        Přidat osobu
      </Button>

      <Card>
        <h2 className="text-lg font-extrabold">Rozpočet a nákup</h2>
        <div className="mt-3 grid grid-cols-2 gap-3">
          <div className="col-span-2">
            <label htmlFor="budget" className="text-sm font-semibold">Měsíční rozpočet (Kč)</label>
            <Input id="budget" inputMode="numeric" className={inputCls} value={draft.monthlyBudget || ""} onChange={(e) => set("monthlyBudget", num(e.target.value))} />
            <p className="mt-1 text-sm text-muted-foreground">To je asi {kc(weeklyBudget(draft))} na týden.</p>
          </div>
          <div>
            <label htmlFor="shop-date" className="text-sm font-semibold">Den nákupu</label>
            <Input id="shop-date" type="date" className={inputCls} value={draft.shopDate} onChange={(e) => e.target.value && set("shopDate", e.target.value)} />
          </div>
          <div>
            <label htmlFor="shop-time" className="text-sm font-semibold">Čas nákupu</label>
            <Input id="shop-time" type="time" className={inputCls} value={draft.shopTime} onChange={(e) => e.target.value && set("shopTime", e.target.value)} />
          </div>
        </div>
        <h3 className="mt-4 text-sm font-semibold">Obchody</h3>
        <div className="mt-2 flex flex-wrap gap-2">
          {stores.map((s) => (
            <Chip
              key={s}
              active={draft.stores.includes(s)}
              onClick={() => set("stores", draft.stores.includes(s) ? draft.stores.filter((x) => x !== s) : [...draft.stores, s])}
            >
              {s}
            </Chip>
          ))}
        </div>
      </Card>

      <Card>
        <h2 className="text-lg font-extrabold">Co jíme</h2>
        <label htmlFor="diet" className="mt-3 block text-sm font-semibold">Strava</label>
        <select id="diet" className={cn(fieldCls, "mt-1")} value={draft.diet} onChange={(e) => set("diet", e.target.value as Settings["diet"])}>
          {(Object.keys(DIET_LABELS) as Settings["diet"][]).map((d) => (
            <option key={d} value={d}>{DIET_LABELS[d]}</option>
          ))}
        </select>
        <label htmlFor="avoid" className="mt-3 block text-sm font-semibold">Nechceme (odděl čárkami)</label>
        <Input id="avoid" className={inputCls} value={draft.avoid} onChange={(e) => set("avoid", e.target.value)} />
        <Tastes draft={draft} set={set} />
        <div className="mt-3 divide-y divide-border">
          {(
            [
              ["treat", "Sobota na zaprasení"],
              ["noLactose", "Bez laktózy"],
              ["noGluten", "Bez lepku"],
            ] as const
          ).map(([key, label]) => (
            <div key={key} className="flex min-h-12 items-center justify-between gap-3">
              <label htmlFor={`sw-${key}`} className="text-sm font-semibold">{label}</label>
              <Switch id={`sw-${key}`} checked={draft[key]} onCheckedChange={(v) => set(key, v)} />
            </div>
          ))}
        </div>
      </Card>

      <div>
        <Button variant="cta" size="touch" className="w-full" disabled={gen.busy} onClick={() => void saveAndBuild()}>
          {gen.busy ? "Skládám…" : "Uložit a sestavit nový jídelníček"}
        </Button>
        {formError || gen.error ? (
          <p role="alert" className="mt-2 text-sm font-semibold text-destructive">{formError ?? gen.error}</p>
        ) : null}
        <p className="mt-3 text-xs text-muted-foreground">
          Kalorie počítáme podle Mifflin-St Jeor. Jsou orientační a nejsou lékařským doporučením.
        </p>
      </div>

      <Card>
        <h2 className="text-lg font-extrabold">Akce z tabulky</h2>
        <label htmlFor="deals-url" className="mt-3 block text-sm font-semibold">Adresa tabulky s akcemi (CSV)</label>
        <Input
          id="deals-url"
          type="url"
          inputMode="url"
          placeholder="https://"
          className={inputCls}
          value={draft.dealsCsvUrl}
          onChange={(e) => set("dealsCsvUrl", e.target.value)}
        />
        <p className="mt-1 text-xs text-muted-foreground">
          Nech prázdné pro výchozí akce z letáků. Při otevření aplikace se akce načtou samy, nejvýš jednou za 6 hodin.
        </p>
        <Button variant="default" size="touch" className="mt-3 w-full" disabled={syncing} onClick={() => void saveUrlAndSync()}>
          {syncing ? "Načítám…" : "Uložit adresu a načíst akce"}
        </Button>
      </Card>

      <WorkoutCard userId={app.user.id} />

      <Card>
        <h2 className="text-lg font-extrabold">Domácnost</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Partner si založí účet svým e-mailem a zadá tenhle kód pozvánky. Pak uvidíte totéž.
        </p>
        <div className="mt-3 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
          <span className="truncate font-mono text-2xl font-extrabold tracking-widest">{app.household.invite_code}</span>
          <Button variant="outline" size="touch" onClick={() => void copyCode()}>
            Kopírovat
          </Button>
        </div>
        <label htmlFor="join-code" className="mt-5 block text-sm font-semibold">Připojit se k jiné domácnosti</label>
        <div className="mt-1 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
          <Input
            id="join-code"
            placeholder="Kód pozvánky"
            value={joinCode}
            onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
            autoCapitalize="characters"
            autoComplete="off"
            className="h-11 rounded-xl tracking-widest"
          />
          <Button variant="default" size="touch" disabled={moving || joinCode.trim().length < 4} onClick={askJoin}>
            Připojit
          </Button>
        </div>
        {moveError ? (
          <p role="alert" className="mt-2 text-sm font-semibold text-destructive">{moveError}</p>
        ) : null}
        <Button variant="outline" size="touch" className="mt-4 w-full text-destructive" disabled={moving} onClick={() => setConfirm("leave")}>
          Opustit domácnost
        </Button>
        <Button variant="outline" size="touch" className="mt-3 w-full" onClick={() => void signOut()}>
          Odhlásit se
        </Button>
      </Card>

      <AlertDialog open={confirm !== null} onOpenChange={(o) => !o && setConfirm(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{confirm === "leave" ? "Opustit domácnost?" : "Připojit se k jiné domácnosti?"}</AlertDialogTitle>
            <AlertDialogDescription>
              {confirm === "leave"
                ? "Přestaneš vidět plán a deník téhle domácnosti. Pokud jsi v ní sám/sama, smažou se. Dostaneš novou prázdnou domácnost a projdeš úvodním nastavením. Pokračovat?"
                : "Tvůj současný plán a deník se smažou a uvidíš plán domácnosti, ke které se připojuješ. Pokračovat?"}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Zrušit</AlertDialogCancel>
            <AlertDialogAction onClick={() => confirm && void move(confirm)}>Pokračovat</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Screen>
  );
}

function WorkoutCard({ userId }: { userId: string }) {
  const { workout, update } = useWorkout(userId);
  const save = (patch: Parameters<typeof update>[0]) =>
    update(patch).catch(() => toast.error("Nepodařilo se uložit. Zkus to znovu."));
  return (
    <Card>
      <h2 className="text-lg font-extrabold">Cvičení</h2>
      <p className="mt-1 text-sm text-muted-foreground">Jen pro tebe, ostatní v domácnosti ho nevidí.</p>
      <label className="mt-3 flex min-h-11 items-center justify-between gap-3 font-semibold">
        Chci cvičební program
        <Switch checked={workout.enabled} onCheckedChange={(v) => void save({ enabled: v })} />
      </label>
      {workout.enabled ? (
        <>
          <label className="flex min-h-11 items-center justify-between gap-3 font-semibold">
            Upozornění na zápěstí
            <Switch checked={workout.wrist} onCheckedChange={(v) => void save({ wrist: v })} />
          </label>
          <div className="mt-2 space-y-2">
            {WEEK_KEYS.map((k) => (
              <label key={k} className="grid grid-cols-[6rem_minmax(0,1fr)] items-center gap-3 text-sm font-semibold">
                {WEEK_LABELS[k]}
                <select
                  className={fieldCls}
                  value={workout.week[k]}
                  onChange={(e) => void save({ week: { ...workout.week, [k]: e.target.value as ActivityKey } })}
                >
                  {ACTIVITY_KEYS.map((a) => (
                    <option key={a} value={a}>
                      {ACTIVITIES[a].name}
                    </option>
                  ))}
                </select>
              </label>
            ))}
          </div>
        </>
      ) : null}
    </Card>
  );
}

const LEVELS: [Level, string][] = [
  [0, "Málokdy"],
  [1, "Občas"],
  [2, "Často"],
];
const BREAKFASTS: [NonNullable<Settings["breakfast"]>, string, string][] = [
  ["fit", "Fit", "kaše, jogurty, vajíčka"],
  ["mix", "Mix", "střídá fit i pečivo se šunkou"],
  ["classic", "Klasika", "rohlíky, chleba, vajíčka, párky"],
];

/** Chutě domácnosti: jak často jaká kuchyně a jaké snídaně. Plán dál hlídá kalorie, bílkoviny a zeleninu. */
function Tastes({
  draft,
  set,
}: {
  draft: AppSettings;
  set: <K extends keyof AppSettings>(key: K, value: AppSettings[K]) => void;
}) {
  const rows: [string, Level, (l: Level) => void][] = [
    [
      "Asijská kuchyně",
      asianLevel(draft),
      (l) => {
        set("asianLevel", l);
        set("asian", l === 2);
      },
    ],
    ["Česká kuchyně (guláš, knedlíky, uzené…)", czechLevel(draft), (l) => set("czechLevel", l)],
  ];
  return (
    <div className="mt-4 space-y-4">
      <p className="text-sm text-muted-foreground">
        Co máte rádi. Jídelníček zůstane vyvážený, jen bude víc toho, co vám chutná.
      </p>
      {rows.map(([label, value, onPick]) => (
        <div key={label}>
          <p className="text-sm font-semibold">{label}</p>
          <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label={label}>
            {LEVELS.map(([l, name]) => (
              <Chip key={l} active={value === l} onClick={() => onPick(l)}>
                {name}
              </Chip>
            ))}
          </div>
        </div>
      ))}
      <div>
        <p className="text-sm font-semibold">Snídaně</p>
        <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label="Snídaně">
          {BREAKFASTS.map(([b, name]) => (
            <Chip key={b} active={draft.breakfast === b} onClick={() => set("breakfast", b)}>
              {name}
            </Chip>
          ))}
        </div>
        <p className="mt-1 text-xs text-muted-foreground">
          {BREAKFASTS.find(([b]) => b === draft.breakfast)?.[2] ?? "Vyber, jaké snídaně chcete."}
        </p>
      </div>
    </div>
  );
}
