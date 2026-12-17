import { Link, createFileRoute } from "@tanstack/react-router";

import { buttonVariants } from "@/components/ui/button";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Týden na talíři – jídelníček a nákup z akcí" },
      {
        name: "description",
        content: "Sestav si týdenní jídelníček z aktuálních akcí, vař ve várkách a vejdi se do rozpočtu.",
      },
      { property: "og:title", content: "Týden na talíři – jídelníček a nákup z akcí" },
      {
        property: "og:description",
        content: "Sestav si týdenní jídelníček z aktuálních akcí, vař ve várkách a vejdi se do rozpočtu.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Index,
});

function Index() {
  return (
    <div className="flex min-h-dvh flex-col bg-header text-header-foreground">
      <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-6 py-12">
        <img src="/icon-192.png" alt="" width={88} height={88} className="rounded-3xl shadow-lg" />
        <h1 className="mt-6 text-4xl font-extrabold tracking-tight">Týden na talíři</h1>
        <p className="mt-3 text-lg opacity-90">
          Jídelníček na celý týden z aktuálních akcí. Vaříte ve várkách, jíte vyváženě a hlídáte rozpočet.
        </p>
        <Link to="/jidelnicek" className={buttonVariants({ variant: "cta", size: "touch", className: "mt-8 w-full" })}>
          Otevřít jídelníček
        </Link>
        <p className="mt-4 text-sm opacity-80">
          Na iPhonu si aplikaci přidáte na plochu přes Sdílet → Přidat na plochu.
        </p>
      </main>
    </div>
  );
}
