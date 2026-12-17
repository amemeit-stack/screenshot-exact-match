import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { LEAKED_PASSWORD_MSG, MIN_PASSWORD, SHORT_PASSWORD_MSG, isWeakPasswordError, passwordTooShort } from "@/lib/password";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/auth")({
  head: () => ({
    meta: [
      { title: "Přihlášení – Týden na talíři" },
      { name: "description", content: "Přihlas se e-mailem a sdílej jídelníček s domácností." },
      { property: "og:title", content: "Přihlášení – Týden na talíři" },
      { property: "og:description", content: "Přihlas se e-mailem a sdílej jídelníček s domácností." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AuthPage,
});

type Mode = "signin" | "signup" | "forgot";

function AuthPage() {
  const navigate = useNavigate();
  const [mode, setMode] = useState<Mode>("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  useEffect(() => {
    void supabase.auth.getSession().then(({ data }) => {
      if (data.session) void navigate({ to: "/jidelnicek", replace: true });
    });
  }, [navigate]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setInfo(null);
    try {
      if (mode === "signin") {
        const { error: err } = await supabase.auth.signInWithPassword({ email, password });
        if (err) {
          setError(
            err.message.toLowerCase().includes("confirm")
              ? "Nejdřív potvrď e-mail odkazem, který jsme ti poslali."
              : "E-mail nebo heslo nesedí.",
          );
          return;
        }
        await navigate({ to: "/jidelnicek", replace: true });
      } else if (mode === "signup") {
        if (passwordTooShort(password)) return setError(SHORT_PASSWORD_MSG);
        const { data, error: err } = await supabase.auth.signUp({
          email,
          password,
          options: { emailRedirectTo: window.location.origin },
        });
        if (err) {
          setError(
            err.message.toLowerCase().includes("already")
              ? "Tenhle e-mail už účet má. Přihlas se."
              : isWeakPasswordError(err)
                ? LEAKED_PASSWORD_MSG
                : "Registrace se nepovedla. Zkus to prosím znovu.",
          );
          return;
        }
        if (data.session) await navigate({ to: "/jidelnicek", replace: true });
        else setInfo("Poslali jsme ti e-mail. Klikni v něm na odkaz a pak se přihlas.");
      } else {
        const { error: err } = await supabase.auth.resetPasswordForEmail(email, {
          redirectTo: `${window.location.origin}/reset-password`,
        });
        if (err) setError("E-mail se nepodařilo odeslat. Zkus to znovu.");
        else setInfo("Pokud účet existuje, přišel ti e-mail s odkazem na nové heslo.");
      }
    } finally {
      setBusy(false);
    }
  };

  const title = mode === "signin" ? "Přihlášení" : mode === "signup" ? "Nový účet" : "Zapomenuté heslo";
  const action = mode === "signin" ? "Přihlásit se" : mode === "signup" ? "Vytvořit účet" : "Poslat odkaz";

  return (
    <div className="mx-auto flex min-h-dvh max-w-md flex-col">
      <header className="bg-header px-6 pt-[calc(env(safe-area-inset-top)+2rem)] pb-8 text-header-foreground">
        <p className="text-sm font-semibold opacity-90">Týden na talíři</p>
        <h1 className="mt-1 text-3xl font-extrabold tracking-tight">{title}</h1>
      </header>
      <main className="flex-1 px-6 py-6">
        <form onSubmit={submit} method="post" action="/auth" className="space-y-4">
          <div>
            <label htmlFor="email" className="text-sm font-semibold">
              E-mail
            </label>
            <Input
              id="email"
              name="email"
              type="email"
              inputMode="email"
              required
              autoComplete="username"
              autoCapitalize="none"
              autoCorrect="off"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="mt-1 h-12 rounded-xl"
            />
          </div>
          {mode !== "forgot" ? (
            <div>
              <label htmlFor="password" className="text-sm font-semibold">
                Heslo
              </label>
              <Input
                id="password"
                name="password"
                type="password"
                required
                minLength={mode === "signup" ? MIN_PASSWORD : undefined}
                autoComplete={mode === "signin" ? "current-password" : "new-password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="mt-1 h-12 rounded-xl"
              />
            </div>
          ) : null}
          {error ? (
            <p role="alert" className="text-sm font-semibold text-destructive">
              {error}
            </p>
          ) : null}
          {info ? (
            <p role="status" className="rounded-xl bg-secondary p-3 text-sm font-semibold text-secondary-foreground">
              {info}
            </p>
          ) : null}
          <Button type="submit" variant="cta" size="touch" className="w-full" disabled={busy}>
            {busy ? "Chvilku…" : action}
          </Button>
        </form>
        <div className="mt-4 flex flex-col items-start">
          {mode !== "signin" ? (
            <button type="button" className="min-h-11 text-sm font-bold text-primary underline" onClick={() => setMode("signin")}>
              Už mám účet, přihlásit se
            </button>
          ) : null}
          {mode !== "signup" ? (
            <button type="button" className="min-h-11 text-sm font-bold text-primary underline" onClick={() => setMode("signup")}>
              Vytvořit nový účet
            </button>
          ) : null}
          {mode === "signin" ? (
            <button type="button" className="min-h-11 text-sm font-bold text-primary underline" onClick={() => setMode("forgot")}>
              Zapomněl(a) jsem heslo
            </button>
          ) : null}
        </div>
      </main>
    </div>
  );
}
