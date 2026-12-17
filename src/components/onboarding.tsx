import { useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, Screen } from "@/components/shell";
import { supabase } from "@/integrations/supabase/client";
import { defaultSettings } from "@/lib/app-settings";
import { iso } from "@/lib/planner";
import { asJson, householdQuery, type Household } from "@/lib/queries";

export function Onboarding({ userId, household }: { userId: string; household: Household | null }) {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const done = () => qc.invalidateQueries({ queryKey: householdQuery(userId).queryKey });

  const create = async () => {
    setBusy(true);
    setError(null);
    try {
      // Po opuštění domácnosti už prázdná domácnost existuje, jen jí chybí nastavení.
      let data = household?.id;
      if (!data) {
        const made = await supabase.rpc("create_household", { _name: "Naše domácnost" });
        if (made.error) throw made.error;
        data = made.data;
      }
      const settings = asJson(defaultSettings(iso(new Date())));
      const up = await supabase.from("households").update({ settings }).eq("id", data);
      if (up.error) throw up.error;
      await done();
      // Nová domácnost má obecné údaje: rovnou do Profilu, ať si je člověk vyplní.
      await navigate({ to: "/profil" });
    } catch (e) {
      console.error(e);
      setError("Domácnost se nepodařilo založit. Zkus to prosím znovu.");
    } finally {
      setBusy(false);
    }
  };

  const join = async () => {
    setBusy(true);
    setError(null);
    try {
      const { error: e } = await supabase.rpc("join_household", { _code: code });
      if (e) {
        setError(e.message.includes("invalid_code") ? "Tenhle kód neznáme. Zkontroluj ho prosím." : "Připojení se nepodařilo.");
        return;
      }
      await done();
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen title="Vítej v Týdnu na talíři">
      <Card>
        <h2 className="text-lg font-extrabold">Začínáme spolu</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Založ domácnost a v Profilu vyplň, kdo u vás jí. Partnerovi pak pošli kód pozvánky, který najdeš taky v Profilu.
        </p>
        <Button variant="cta" size="touch" className="mt-4 w-full" disabled={busy} onClick={create}>
          Založit domácnost
        </Button>
      </Card>
      <Card>
        <h2 className="text-lg font-extrabold">Mám kód pozvánky</h2>
        <label htmlFor="invite" className="mt-3 block text-sm font-semibold">
          Kód pozvánky
        </label>
        <Input
          id="invite"
          value={code}
          onChange={(e) => setCode(e.target.value.toUpperCase())}
          autoCapitalize="characters"
          autoComplete="off"
          className="mt-1 h-12 rounded-xl text-lg tracking-widest"
        />
        <Button variant="default" size="touch" className="mt-3 w-full" disabled={busy || code.trim().length < 4} onClick={join}>
          Připojit se
        </Button>
      </Card>
      {error ? (
        <p role="alert" className="text-sm font-semibold text-destructive">
          {error}
        </p>
      ) : null}
    </Screen>
  );
}
