# Veridom Ghost Hunter

**Find the defects in a house before they are buried in it.**

On a building site the expensive mistakes get covered up: screed poured over pipes nobody pressure-tested, drywall over a vapour barrier nobody photographed, a socket moved away from where the plan put it. Years later they come back as "ghosts" — damp, cold walls, failed inspections — and the owner has no proof of what happened on the day.

Veridom Ghost Hunter revives the old paper construction diary (*Bautagebuch*) as a tamper-evident, hash-chained log. It then hunts for ghosts by comparing three sources: the approved plan, the diary with its photos, and a checklist of what must be checked before something is covered. Every finding cites its sources. A missing proof is a finding too.

**Live demo:** https://khrisdidukh.github.io/veridom-ghost-hunter/ (click "Load demo project")

Built for **Kiroween 2026** (Frankenstein category) with **Kiro**, as a new module of [Veridom](https://veridom.space), a house-building control app for private builders in Austria.

## What it does

- **Bautagebuch.** Daily entries: who was on site, what was done, deliveries, problems, photos, weather (Open-Meteo archive). You can dictate entries (Web Speech, `de-AT`). Each entry is hash-chained to the previous one (SHA-256 over a canonical serialisation). Entries are never edited: a correction is a new entry that points to the old one, so the history stays visible.
- **Plan.** The PDF plan sheets, with plan areas drawn on top.
- **Photos.** EXIF date and GPS are read in the browser, and each photo is linked to plan areas.
- **Ghost hunt.** Four deterministic rules:
  - *plan deviation*: the diary records work that differs from the plan;
  - *missing evidence before cover-up*: a required check has no diary entry or photo before the covering work;
  - *source contradiction*: the photo date does not match the diary date;
  - *work without evidence*: no photo and no plan area.

  Findings are sorted by severity (already covered, cover-up soon, info). Every source in a finding opens the plan, the diary entry or the photo.
- **Checklist.** Checks per plan area. Where a building norm applies, the app names the document, edition, issuer and the date it was reviewed. It never quotes values from paywalled norms.
- **Export / import.** JSON plus a ZIP of photos. The chain is verified before export and again on import.
- **Demo project.** A fictional flat renovation in Klosterneuburg with 2 plan sheets, 20 diary days, 30 photos and exactly four planted ghosts.

Everything runs in the browser and data stays in IndexedDB. There is no backend and no account.

## The Frankenstein part

The project stitches together things that were never meant to meet: a paper-era legal habit (the Bautagebuch), scanned architectural plans, phone photos with EXIF, historical weather, building-norm checklists, and a ghost hunter that is not allowed to assert anything without a source.

## How Kiro built it

The whole app was built spec-first in Kiro. See [`.kiro/`](.kiro/).

- **Steering** ([`.kiro/steering`](.kiro/steering)): `product.md`, `tech.md`, `structure.md` and `evidence-rules.md`. The last one sets the project's core rule: no claim without a source, and norms are named, never quoted.
- **Spec** ([`.kiro/specs/ghost-hunter`](.kiro/specs/ghost-hunter)): `requirements.md` in EARS notation (437 lines), `design.md` (832 lines) and `tasks.md`, a 60-task plan in 13 phases. Every task links back to its requirement.
- **Custom agent** ([`.kiro/agents/ghost-builder.json`](.kiro/agents/ghost-builder.json)): it implements `tasks.md` one task at a time, test-first, with a restricted toolset (read and write files only). Agent hooks keep it honest:
  - `postToolUse` on every file write runs the type-checker;
  - `stop` runs the test suite;
  - `agentSpawn` shows `git status`.
- **Driven from the Kiro CLI**, phase by phase (`kiro-cli chat --agent ghost-builder`). The commit history shows one commit per phase.
- **Property-based tests** (fast-check):
  - the chain verifies if and only if it is untouched;
  - every finding cites only sources that exist;
  - the ghost hunt is deterministic under reordering;
  - corrections never alter the original;
  - export → import round-trips the data intact.

Result: 189 tests in 28 files, all green; `tsc --strict` clean; static production build.

## Run it

```bash
npm install
npm run dev          # http://localhost:5173 → "Load demo project"
npx vitest run       # 189 tests
npm run build        # static dist/
npm run demo:build   # regenerate demo plans, project.json and EXIF-stamped photos
```

## Sources and credits

- Demo photos: Wikimedia Commons, CC BY-SA 4.0. Authors are listed in [`public/demo/CREDITS.md`](public/demo/CREDITS.md). The photos are sample data, not a real customer's site.
- Norms are referenced by name and edition only: ÖNORM EN 806-4:2010-07-15, DIN 4108-3:2024-03, OVE E 8101:2025-10-01.
- Weather: [Open-Meteo](https://open-meteo.com/) historical API.

## License

MIT
