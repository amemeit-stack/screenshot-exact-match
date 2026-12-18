<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `get_connector_setup_url` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Project rules

- `src/lib/planner.ts` and `src/data/catalog.json` are supplied by the user: call the planner, never rewrite or re-derive its logic in UI code. Why: the user owns the planning rules. Local changes: the `@ts-nocheck` header, `export` on `CARB_KCAL`/`carbFactor`, and (asked by the user 17. 12.) taste settings `asianLevel`/`czechLevel`/`breakfast` (`taste()` weight + small score bonus) with recipe flags `czech`/`czechOnly`/`porridge`. Also optional `Person.extraKcal` (daily kcal outside the plan, subtracted in `target`, max 800). Households saved before that get `asianLevel` from `asian` and `czechLevel` 0 in `normalizeSettings`.
- All dates and "today" are local-time `YYYY-MM-DD` strings via `iso`/`parseD`/`addDays` from the planner; never `toISOString()` for dates. Why: UTC shifts the day for Czech users.
- Household data is read and written from the browser with the generated client under RLS; `households.settings` holds `AppSettings` (planner `Settings` plus app-only keys). Why: both phones share one household row.
- Deals sync runs as a server function (`src/lib/sync-deals.functions.ts`), not an edge function. Why: edge functions are not used on this stack.
- Dark mode follows the system via `prefers-color-scheme` (no `.dark` class toggle). Why: user requirement.
