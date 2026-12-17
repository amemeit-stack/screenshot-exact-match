import { Drawer, DrawerContent, DrawerDescription, DrawerHeader, DrawerTitle } from "@/components/ui/drawer";
import { amount } from "@/lib/format";
import { CARB_KCAL, ITEMS, carbFactor, recipeKcal, type Person, type Recipe } from "@/lib/planner";

export function RecipeSheet({
  recipe,
  people,
  k,
  onClose,
}: {
  recipe: Recipe | null;
  people: Person[];
  k: number[];
  onClose: () => void;
}) {
  return (
    <Drawer open={recipe !== null} onOpenChange={(o) => (o ? undefined : onClose())} shouldScaleBackground={false}>
      <DrawerContent className="mx-auto max-h-[88dvh] max-w-md">
        {recipe ? (
          <div className="overflow-y-auto px-4 pb-[calc(env(safe-area-inset-bottom)+1.5rem)]">
            <DrawerHeader className="px-0 text-left">
              <DrawerTitle className="text-xl font-extrabold">{recipe.name}</DrawerTitle>
              <DrawerDescription>
                {people.map((p, i) => `${p.name} ${Math.round(recipeKcal(recipe, p) * (k[i] ?? 1))} kcal`).join(" · ")}
              </DrawerDescription>
            </DrawerHeader>
            <h3 className="text-sm font-extrabold">Suroviny</h3>
            <ul className="mt-2 divide-y divide-border">
              {Object.entries(recipe.ingredients).map(([id, base]) => {
                const item = ITEMS[id];
                const unit = item?.unit ?? "g";
                const per = people.map((p, i) => base * (k[i] ?? 1) * (CARB_KCAL[id] ? carbFactor(p) : 1));
                const total = per.reduce((a, b) => a + b, 0);
                return (
                  <li key={id} className="py-2">
                    <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-3 text-sm">
                      <span className="font-semibold">{item?.name ?? id}</span>
                      <span className="font-bold">{amount(total, unit)}</span>
                    </div>
                    <div className="text-xs text-muted-foreground">
                      na talíř: {people.map((p, i) => `${p.name} ${amount(per[i] ?? 0, unit)}`).join(" · ")}
                      {CARB_KCAL[id] ? " (příloha podle cíle)" : ""}
                    </div>
                  </li>
                );
              })}
            </ul>
            <h3 className="mt-4 text-sm font-extrabold">Postup</h3>
            <p className="mt-1 text-sm leading-relaxed">{recipe.steps}</p>
          </div>
        ) : null}
      </DrawerContent>
    </Drawer>
  );
}
