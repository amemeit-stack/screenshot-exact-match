import { Link } from "@tanstack/react-router";
import { CalendarDays, Dumbbell, NotebookPen, ShoppingBasket, Tag, UserRound } from "lucide-react";
import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

export const fieldCls =
  "h-11 w-full rounded-xl border border-input bg-background px-3 text-base text-foreground focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring";

export function Screen({ title, header, children }: { title: string; header?: ReactNode; children: ReactNode }) {
  return (
    <div className="mx-auto min-h-dvh max-w-md pb-28">
      <header className="bg-header px-4 pt-[calc(env(safe-area-inset-top)+0.875rem)] pb-4 text-header-foreground">
        <h1 className="truncate text-2xl font-extrabold tracking-tight">{title}</h1>
        {header}
      </header>
      <main className="space-y-4 px-4 py-4">{children}</main>
    </div>
  );
}

const TABS = [
  { to: "/jidelnicek", label: "Jídelníček", icon: CalendarDays },
  { to: "/cviceni", label: "Cvičení", icon: Dumbbell },
  { to: "/nakup", label: "Nákup", icon: ShoppingBasket },
  { to: "/akce", label: "Akce", icon: Tag },
  { to: "/denik", label: "Deník", icon: NotebookPen },
  { to: "/profil", label: "Profil", icon: UserRound },
] as const;

/** Spodní navigace. Záložka Cvičení je jen pro toho, kdo má cvičební program zapnutý. */
export function BottomNav({ workout = false }: { workout?: boolean }) {
  const tabs = TABS.filter((t) => workout || t.to !== "/cviceni");
  return (
    <nav
      aria-label="Hlavní navigace"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-background/95 pb-[env(safe-area-inset-bottom)] backdrop-blur"
    >
      <div className={cn("mx-auto grid max-w-md", tabs.length > 5 ? "grid-cols-6" : "grid-cols-5")}>
        {tabs.map(({ to, label, icon: Icon }) => (
          <Link
            key={to}
            to={to}
            className="flex min-h-14 flex-col items-center justify-center gap-0.5 text-[11px] font-semibold text-muted-foreground"
            activeProps={{ className: "text-primary" }}
          >
            <Icon className="size-6" aria-hidden />
            {label}
          </Link>
        ))}
      </div>
    </nav>
  );
}

export function Card({ className, children }: { className?: string; children: ReactNode }) {
  return <section className={cn("rounded-2xl border border-border bg-card p-4 shadow-xs", className)}>{children}</section>;
}

export function Tile({ label, value, sub, over }: { label: string; value: string; sub?: string; over?: boolean }) {
  return (
    <div className="rounded-2xl border border-border bg-card p-3">
      <div className="text-xs font-semibold text-muted-foreground">{label}</div>
      <div className={cn("mt-1 text-xl font-extrabold", over && "text-destructive")}>{value}</div>
      {sub ? <div className="text-xs text-muted-foreground">{sub}</div> : null}
    </div>
  );
}

export function Pill({ tone = "muted", children }: { tone?: "muted" | "green" | "tomato"; children: ReactNode }) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-bold whitespace-nowrap",
        tone === "muted" && "bg-muted text-muted-foreground",
        tone === "green" && "bg-secondary text-secondary-foreground",
        tone === "tomato" && "bg-tomato text-tomato-foreground",
      )}
    >
      {children}
    </span>
  );
}

export function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        "min-h-11 rounded-full border px-4 text-sm font-semibold transition-colors",
        active ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card text-foreground",
      )}
    >
      {children}
    </button>
  );
}

export function Bar({ value, max, over }: { value: number; max: number; over?: boolean }) {
  const pct = max > 0 ? Math.min(100, Math.round((value / max) * 100)) : 0;
  return (
    <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
      <div className={cn("h-full rounded-full", over ? "bg-tomato" : "bg-primary")} style={{ width: `${pct}%` }} />
    </div>
  );
}
