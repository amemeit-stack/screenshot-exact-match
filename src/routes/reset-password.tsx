import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { LEAKED_PASSWORD_MSG, MIN_PASSWORD, SHORT_PASSWORD_MSG, isWeakPasswordError, passwordTooShort } from "@/lib/password";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/reset-password")({
  head: () => ({
    meta: [
      { title: "Nové heslo – Týden na talíři" },
      { name: "description", content: "Nastav si nové heslo k účtu." },
      { property: "og:title", content: "Nové heslo – Týden na talíři" },
      { property: "og:description", content: "Nastav si nové heslo k účtu." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: ResetPassword,
});

function ResetPassword() {
  const navigate = useNavigate();
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      if (passwordTooShort(password)) return setError(SHORT_PASSWORD_MSG);
      const { error: err } = await supabase.auth.updateUser({ password });
      if (err) {
        setError(
          isWeakPasswordError(err)
            ? LEAKED_PASSWORD_MSG
            : "Heslo se nepodařilo změnit. Otevři prosím odkaz z e-mailu znovu.",
        );
        return;
      }
      await navigate({ to: "/jidelnicek", replace: true });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto flex min-h-dvh max-w-md flex-col">
      <header className="bg-header px-6 pt-[calc(env(safe-area-inset-top)+2rem)] pb-8 text-header-foreground">
        <p className="text-sm font-semibold opacity-90">Týden na talíři</p>
        <h1 className="mt-1 text-3xl font-extrabold tracking-tight">Nové heslo</h1>
      </header>
      <main className="flex-1 px-6 py-6">
        <form onSubmit={submit} className="space-y-4">
          <div>
            <label htmlFor="new-password" className="text-sm font-semibold">
              Nové heslo
            </label>
            <Input
              id="new-password"
              type="password"
              required
              minLength={MIN_PASSWORD}
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="mt-1 h-12 rounded-xl"
            />
          </div>
          {error ? (
            <p role="alert" className="text-sm font-semibold text-destructive">
              {error}
            </p>
          ) : null}
          <Button type="submit" variant="cta" size="touch" className="w-full" disabled={busy}>
            {busy ? "Ukládám…" : "Uložit heslo"}
          </Button>
        </form>
      </main>
    </div>
  );
}
