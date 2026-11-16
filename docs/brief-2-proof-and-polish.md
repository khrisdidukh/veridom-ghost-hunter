# Brief 2 — proof and polish (input for the second Kiro spec)

Date: 16 Nov 2026. Source: a Playwright audit of the live build at 1440 px and 390 px, read against the Kiroween judging criteria (impact, Kiro use, design, idea, presentation).

The first spec (`.kiro/specs/ghost-hunter`) is done: 189 tests green. This brief lists what the audit found and what the product still needs. Keep every rule in `.kiro/steering`. No runtime LLM, no backend, no new network calls.

## A. Bugs found in the audit

- **A1. Phone layout is broken.** At 390 px the navigation stays a 220 px left column and the content is squeezed into ~150 px (finding titles wrap one word per line). Needed: under 760 px the navigation becomes a bottom tab bar (six items, icons + short labels, safe-area padding), all screens are one column, no horizontal page scroll, tap targets at least 44 px.
- **A2. Plan sheet is clipped.** At 100 % the PDF canvas is wider than its container and the right edge is cut off. Needed: "fit to width" by default, zoom steps on top of that, horizontal scroll only when zoomed in.
- **A3. Area labels are drawn twice** (once in the PDF, once in the SVG overlay with a heavy outline) and are hard to read. Needed: the PDF carries the drawing, the overlay carries one clean label per area.
- **A4. The demo plan does not look like a plan.** Rooms are coloured boxes that stick out of the building outline. Needed: `scripts/generate-plans.mjs` draws a believable flat: thick outer walls, inner walls, door openings with swing arcs, window marks, a dimension line, a north arrow, a title block (sheet number, title, scale 1:50, "DEMO — sample plan, not a real site"). The electrical sheet shows the same walls in grey plus socket symbols at the planned positions (the living-room socket on the north wall, where the plan puts it). All rooms sit inside the outline. Area polygons in `demo-layout.mjs` stay the single source of truth.
- **A5. Demo photos contradict the story.** A vapour-barrier membrane photo is attached to the drywall day and the jointing day in the living room, which undermines the ghost "no vapour barrier evidence before drywall". Underfloor-heating photos sit in the hallway; tiling and kitchen-unit days carry unrelated photos; photos are duplicated to reach 30. Needed: every photo is used once and only where its real subject matches the diary line. Adjust the story to the 17 Creative Commons photos we have (8 underfloor heating, 5 screed, 1 electrical rough-in, 1 roof window with membrane, 2 vapour barrier):
  - add a **Bedroom** area to sheet A.01; the vapour barrier there *was* photographed before drywall (the two vapour-barrier photos), so its check is satisfied. This is the "how it should look" contrast to the living room;
  - underfloor heating and screed run through bathroom, kitchen and hallway, so those photos fit those rooms;
  - days whose work we have no photo for (demolition, tiling, kitchen units, jointing) keep their plan area and simply have no photo;
  - the demo keeps exactly four ghosts, the same four as today. Update `demoData.ts`, the generator scripts, `project.json`, the tests and the README numbers (20 diary days, 17 photos).
- **A6. Advice in findings is generic.** "Inspect behind the covering work if feasible" is the same for every check. Needed: a check can carry its own `ifMissed` advice (plain text written by the checklist author) with two parts, `now` and `later`, and the finding shows them as "What to do now" and "What it takes later". The demo checks get concrete, honest text, for example: pipework pressure test → *now: ask the plumber for the signed pressure-test record; if there is none, repeat the test before tiling. Later: a leak under finished tiles means opening the floor.* No prices and no norm values anywhere. When a check has no `ifMissed`, the current generic text stays.
- **A7. Diary screen opens on an empty form.** With entries present, the right pane should open on the latest entry; the form opens from a clear "New entry" button.

## B. Features that make the proof visible

- **B1. Ghost map.** The Plan screen and the top of the Ghosts screen show where the ghosts are: each area with findings gets a ghost marker with a count, coloured by the worst severity, with a slow "haunting" pulse (respect `prefers-reduced-motion`). Clicking a marker opens the findings of that area; a finding's plan source opens the plan with that area highlighted. The Ghosts screen starts with a summary line: how many ghosts, how many already covered, how many about to be covered, how many to clarify.
- **B2. Tamper test.** Settings gets "Try to rewrite history": it changes one word in an old entry *in a copy* of the diary, runs `verifyChain` and shows exactly which entry no longer verifies and why (stored hash vs recomputed hash, shortened), then "Undo". The stored project is never changed. The Diary list shows a small chain mark per entry (verified / broken) and the entry detail shows its hash and the previous hash, shortened, with a copy button.
- **B3. Evidence report.** A print-ready report (browser print → PDF, A4, light paper style): project name, date range, number of entries, chain status and the hash of the last entry, the findings with their sources and advice, then the diary as a table with photo thumbnails, and the photo credits note for the demo. One button: "Evidence report (PDF)" on the Ghosts and Settings screens. This is what an owner hands to the contractor, an expert or a lawyer.
- **B4. First screen.** With no project loaded, show a short landing: the one-line promise ("Find the defects in a house before they are buried in it"), three steps (write the day down → the diary is sealed → the ghost hunt compares plan, diary, photos, checklist), "Load demo project" as the primary action, "Start an empty project" as the secondary one, and a line that this is a module of Veridom (link to https://veridom.space). Loading the demo lands on the Ghosts screen.
- **B5. Look.** The app should feel like one designed product with a Kiroween mood: a blueprint-at-night theme (deep ink background, thin drafting grid behind the plan, pale "ghost light" accent, amber for covered, a quiet serif or drafting-style display face for headings from the system font stack — no font downloads), a small ghost mark as logo (inline SVG), consistent spacing, visible focus rings, AA contrast. Calm, never cartoonish.

## C. Evidence for agents (MCP)

- **C1. `veridom-evidence` MCP server** (`mcp/server.ts`, stdio, JSON-RPC 2.0, no SDK dependency, run with `npx vite-node mcp/server.ts <project.json>`). Read-only tools over an exported project file, all built on the existing pure modules:
  - `project_summary` — counts, date range, chain status;
  - `verify_chain` — result of `verifyChain`;
  - `run_ghost_hunt` — the findings with their sources;
  - `get_diary_entry` — one entry by id or date;
  - `list_checks` — checklist with norm references (document, edition, issuer, reviewedAt; never values);
  - `get_weather_history` — Open-Meteo archive for a date and coordinates (the only tool that uses the network).
  Protocol handling (initialize, tools/list, tools/call, errors) is unit-tested without the network.
- **C2. `ghost-hunter` custom agent** (`.kiro/agents/ghost-hunter.json`): may use only the `veridom-evidence` tools and `fs_read`; no writing, no shell. Its prompt repeats the evidence rules: it explains findings to the owner in plain language and must cite the source ids the tools return; it must say "no evidence" instead of guessing.
- **C3.** Register the server in `.kiro/settings/mcp.json` so Kiro (IDE and CLI) can use it in this workspace.

## Out of scope

Accounts, sync, a backend, runtime LLM calls, prices or cost estimates, norm values.
