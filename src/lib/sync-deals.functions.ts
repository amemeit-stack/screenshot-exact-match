import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Json } from "@/integrations/supabase/types";
import { dealsSourceUrl } from "./app-settings";
import { parseDealsImport } from "./deals";
import { asJson } from "./queries";

const SIX_HOURS = 6 * 60 * 60 * 1000;

export type SyncResult =
  | { status: "ok"; count: number; skipped: number }
  | { status: "fresh" | "no_url" }
  | { status: "error"; message: string };

function safeUrl(raw: string): URL | null {
  try {
    const u = new URL(raw);
    if (u.protocol !== "https:") return null;
    const h = u.hostname.toLowerCase();
    if (h === "localhost" || h.endsWith(".local") || h.endsWith(".internal")) return null;
    if (/^[\d.]+$/.test(h) || h.includes(":")) return null;
    return u;
  } catch {
    return null;
  }
}

/** Stáhne tabulku akcí z adresy v nastavení domácnosti (nebo z výchozí) a uloží ji do deals. Max 1× za 6 h. */
export const syncDeals = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ force: z.boolean().default(false) }).parse(d ?? {}))
  .handler(async ({ context, data }): Promise<SyncResult> => {
    const { supabase, userId } = context;
    const m = await supabase
      .from("household_members")
      .select("household_id")
      .eq("user_id", userId)
      .maybeSingle();
    if (m.error || !m.data) return { status: "error", message: "Domácnost nenalezena." };
    const h = await supabase
      .from("households")
      .select("id, settings")
      .eq("id", m.data.household_id)
      .maybeSingle();
    if (h.error || !h.data) return { status: "error", message: "Domácnost nenalezena." };
    const settings = (h.data.settings && typeof h.data.settings === "object" && !Array.isArray(h.data.settings)
      ? h.data.settings
      : {}) as Record<string, Json | undefined>;
    // Prázdná adresa = výchozí akce z letáků.
    const rawUrl = dealsSourceUrl(settings["dealsCsvUrl"]);
    const last = typeof settings["dealsSyncedAt"] === "string" ? Date.parse(settings["dealsSyncedAt"]) : NaN;
    if (!data.force && Number.isFinite(last) && Date.now() - last < SIX_HOURS) return { status: "fresh" };
    const url = safeUrl(rawUrl);
    if (!url) return { status: "error", message: "Adresa tabulky musí začínat https://." };

    let text: string;
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(10_000) });
      if (!res.ok) return { status: "error", message: `Tabulku se nepodařilo stáhnout (${res.status}).` };
      text = await res.text();
    } catch (e) {
      console.error("sync-deals fetch failed", e);
      return { status: "error", message: "Tabulku se nepodařilo stáhnout." };
    }
    if (text.length > 2_000_000) return { status: "error", message: "Tabulka je příliš velká." };

    const { rows, errors } = parseDealsImport(text, "sync");
    if (!rows.length) return { status: "error", message: errors[0] ?? "V tabulce nejsou žádné akce." };
    let saved = rows.length;
    let up = await supabase.from("deals").upsert(rows, { onConflict: "id" });
    // Ruční akci jiné domácnosti nelze přepsat: vynecháme ji a zbytek uložíme.
    if (up.error?.code === "42501") {
      const locked = await supabase
        .from("deals")
        .select("id")
        .neq("household_id", h.data.id)
        .or("src.is.null,and(src.neq.sync,src.not.like.http*)")
        .order("id")
        .limit(1000);
      if (locked.error) {
        console.error("sync-deals locked lookup failed", locked.error);
        return { status: "error", message: "Akce se nepodařilo uložit." };
      }
      const skip = new Set(locked.data.map((r) => r.id));
      const free = rows.filter((r) => !skip.has(r.id));
      saved = free.length;
      if (free.length) up = await supabase.from("deals").upsert(free, { onConflict: "id" });
    }
    if (saved > 0 && up.error) {
      console.error("sync-deals upsert failed", up.error);
      return { status: "error", message: "Akce se nepodařilo uložit." };
    }
    await supabase
      .from("households")
      .update({ settings: asJson({ ...settings, dealsSyncedAt: new Date().toISOString() }) })
      .eq("id", h.data.id);
    return { status: "ok", count: saved, skipped: errors.length + rows.length - saved };
  });
