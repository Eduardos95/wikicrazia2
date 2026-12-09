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
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Application architecture
- Public content is loaded through a public server function and TanStack Query; mutations use the generated browser client with RLS to preserve ownership boundaries.
- Cloud email/OAuth proves account ownership only; never issue an identity or professional verification badge from client metadata.
- Local simulations in the app (petitions, polls, groups, roles) must never be represented as production services: keep them labeled as demo.
- Wikicrazia is ONE social. The UI is the app in `public/prototipo-originale.html` (Home "La piazza", Dialogo, Esplora, Agisci, Account); `src/components/social-app.tsx` is only the host (Supabase auth, consent dialogs, data) and talks to it through a same-origin `postMessage` bridge (`wk: lab` ↔ `wk: piazza`). All routes (`/`, `/dialogo`, `/esplora`, `/salvati`, `/profilo`) open the same app on a different section; `/originale` redirects to `/`. Do not re-add a second feed, sidebar, search or account UI around it. Cloud-backed: account, posts, comments, likes, saves (ids prefixed `r:` inside the app, never written to its localStorage). Everything else (petitions, polls, groups, dialogue rooms, roles) is local and must stay labeled as demo. Opened standalone (Android app), the app keeps its fully local behaviour.
## Dati reali, dossier e fact-check

- Fonte unica dei dati: `scripts/fetch-archivio.py` (+ testi scritti a mano in `scripts/dossier.json`) genera `src/data/archivio.json` (server) e `public/dati/archivio.json` (app). Non modificare i due JSON a mano: rilancia `python3 -I scripts/fetch-archivio.py`. Lo script si ferma se un id non esiste, un dato manca o una frase non è più coerente coi numeri (`ctrl` nei dossier).
- Ogni dato porta dataset, link, data di aggiornamento e di download. Ogni argomento è `fatto` (verificabile, con dati/documenti) o `lettura` (interpretazione di una posizione): l'interfaccia li etichetta in modo diverso.
- `src/lib/factcheck.ts`: scelta del dossier per parole chiave, prompt, validazione. L'IA può citare solo id presenti nel dossier scelto; id e cifre inventati vengono scartati; senza chiave, oltre il limite o con risposta non valida si mostra il confronto curato dicendolo. Le due posizioni non le scrive mai l'IA.
- `src/lib/factcheck.functions.ts`: server function `verificaPost` (account + consenso, limite per utente, `LOVABLE_API_KEY`, modello da `FACTCHECK_MODEL`, predefinito `google/gemini-3.7-flash`). L'app la raggiunge con l'operazione `factcheck` del ponte in `social-app.tsx`.
- Nel prototipo (`public/prototipo-originale.html`, blocchi «Dati reali…» e «Dialogo: stanze dai dossier»): schede dato nel feed, pannello «Verifica con fonti», dossier in Esplora, stanze di Dialogo dai dossier. I contenuti inventati restano nel file ma sono nascosti finché non si attiva «Mostra i dimostrativi». Il criterio di scelta del dossier nel prototipo è lo stesso del server: se cambi uno, cambia l'altro.
- Non sono stati verificati a mano i numeri della vecchia sezione «Dati pubblici» (cruscotto, Governo, Italia a confronto): non provengono dall'archivio.
