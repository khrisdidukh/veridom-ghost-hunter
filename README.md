# Veridom Ghost Hunter

**Find the defects in a house before they are buried in it.**

On a building site the expensive mistakes get covered up: screed poured over pipes nobody pressure-tested, drywall over a vapour barrier nobody photographed, a socket moved away from where the plan put it. Years later they come back as "ghosts" — damp, cold walls, failed inspections — and the owner has no proof of what happened on the day.

Veridom Ghost Hunter revives the old paper construction diary (*Bautagebuch*) as a tamper-evident, hash-chained log. It then hunts for ghosts by comparing three sources: the approved plan, the diary with its photos, and a checklist of what must be checked before something is covered. Every finding cites its sources. A missing proof is a finding too.

**Live demo:** https://khrisdidukh.github.io/veridom-ghost-hunter/ (click "Load demo project")

Built for **Kiroween 2026** (Frankenstein category) with **Kiro**, as a new module of [Veridom](https://veridom.space), a house-building control app for private builders in Austria.

## What it does

- **Bautagebuch.** Daily entries: who was on site, what was done, deliveries, problems, photos, weather (Open-Meteo archive). You can dictate entries (Web Speech, `de-AT`). Each entry is hash-chained to the previous one (SHA-256 over a canonical serialisation). Entries are never edited: a correction is a new entry that points to the old one, so the history stays visible.
- **Plan.** The PDF plan sheets, fitted to the screen width, with plan areas drawn on top (one label per area) and zoom steps on top of the fit. On a phone the navigation is a bottom tab bar and every screen is one column.
- **Photos.** EXIF date and GPS are read in the browser, and each photo is linked to plan areas.
- **Ghost hunt.** Four deterministic rules:
  - *plan deviation*: the diary records work that differs from the plan;
  - *missing evidence before cover-up*: a required check has no diary entry or photo before the covering work;
  - *source contradiction*: the photo date does not match the diary date;
  - *work without evidence*: no photo and no plan area.

  Findings are sorted by severity (already covered, cover-up soon, info). Every source in a finding opens the plan, the diary entry or the photo. "Work without evidence" is reported when an entry has no photo and no plan area, or a photo but no plan area. An entry with a plan area and no photo is not a finding.
- **Ghost map.** One ghost marker per area that has findings, with a count and the worst severity, on the Plan screen and above the findings list. The Ghosts screen starts with a one-line summary.
- **Advice per check.** A check can carry author-written `ifMissed` advice ("What to do now", "What it takes later"). The app shows it as written and never generates advice, prices or norm values. Checks without it fall back to the generic texts.
- **Checklist.** Checks per plan area. Where a building norm applies, the app names the document, edition, issuer and the date it was reviewed. It never quotes values from paywalled norms.
- **Tamper test.** Settings → "Try to rewrite history" changes one word of an old entry in an in-memory copy, verifies the copy and shows which entry fails and why. The stored project is never touched. Every diary entry carries a Sealed or Broken mark and its shortened hashes.
- **Evidence report.** "Evidence report (PDF)" builds an A4 document with the chain status, the findings with sources and advice, and the diary table with photo thumbnails. Save it as PDF from the browser print dialog.
- **Export / import.** JSON plus a ZIP of photos. The chain is verified before export and again on import.
- **Demo project.** A fictional flat renovation in Klosterneuburg with 2 plan sheets, 20 diary days, 17 photos, 8 checks and exactly four planted ghosts.
- **Agent access (MCP).** A read-only MCP server and a `ghost-hunter` Kiro agent let an AI agent read the evidence and explain it, with ids. See [Ask the evidence](#ask-the-evidence-mcp-server-and-ghost-hunter-agent).

Everything runs in the browser and data stays in IndexedDB. There is no backend and no account.

## The Frankenstein part

The project stitches together things that were never meant to meet: a paper-era legal habit (the Bautagebuch), scanned architectural plans, phone photos with EXIF, historical weather, building-norm checklists, and a ghost hunter that is not allowed to assert anything without a source.

## How Kiro built it

The whole app was built spec-first in Kiro. See [`.kiro/`](.kiro/).

- **Steering** ([`.kiro/steering`](.kiro/steering)): `product.md`, `tech.md`, `structure.md` and `evidence-rules.md`. The last one sets the project's core rule: no claim without a source, and norms are named, never quoted.
- **Spec** ([`.kiro/specs/ghost-hunter`](.kiro/specs/ghost-hunter)): `requirements.md` in EARS notation (437 lines), `design.md` (832 lines) and `tasks.md`, a 60-task plan in 13 phases. Every task links back to its requirement.
- **Custom agent** ([`.kiro/agents/ghost-builder.json`](.kiro/agents/ghost-builder.json)): it implements `tasks.md` one task at a time, test-first, with a restricted toolset (read and write files only). Agent hooks keep it honest:
  - `postToolUse` on every file write runs the type-checker (serialised with `flock`, so parallel writes do not start parallel type-checks);
  - `stop` runs the test suite;
  - `agentSpawn` shows `git status`.
- **Driven from the Kiro CLI**, phase by phase (`kiro-cli chat --agent ghost-builder`). The commit history shows one commit per phase.
- **Property-based tests** (fast-check):
  - the chain verifies if and only if it is untouched;
  - every finding cites only sources that exist;
  - the ghost hunt is deterministic under reordering;
  - corrections never alter the original;
  - export → import round-trips the data intact.

- **Second spec** ([`.kiro/specs/proof-and-polish`](.kiro/specs/proof-and-polish)): a Playwright audit of the first build found layout bugs, a demo whose photos did not match its story and generic advice. The spec fixes those, makes the proof visible (ghost map, tamper test, evidence report, landing screen) and adds the read-only MCP server and the `ghost-hunter` agent. Property tests P8–P24 extend the first list.

- **Vibe coding for the small things.** After the spec work, a Playwright check of the live build and a real Kiro CLI session with the `ghost-hunter` agent found four problems. Each was fixed with one plain-language prompt to the same agent, without a spec: the model API rejected a top-level `oneOf` in one MCP tool schema; the photo originals were being deployed (16 MB) and the photos were too heavy for a phone; finding titles were cut off at 390 px; the report's diary table was squeezed on A4. The prompts and answers are in [`docs/kiro-sessions`](docs/kiro-sessions) (`vibe1`–`vibe4`).
- **A Kiro power** ([`powers/veridom-evidence`](powers/veridom-evidence)): the evidence tools and rules packaged in the Agent Plugins format, so any Kiro agent gets them on demand, not only `ghost-hunter`. `plugin.json` (activation keywords such as *bautagebuch*, *screed*, *pressure test*), `mcp.json` (the same read-only server) and two skills: `explain-ghosts` and `contractor-letter` (a polite request to the contractor for the missing proof, English and German, never sent). The power was written by `ghost-builder` from one prompt, test first (`tests/powers`), installed with `kiro-cli powers install ./powers/veridom-evidence`, and used by the default Kiro CLI agent in `power-demo.log`: it activated the power, read the `contractor-letter` skill, verified the chain and drafted the letter with the real finding, check and diary ids. Without tool access (`power-demo-no-access.log`) it refused to write the letter from guessed ids.
- **Session logs.** [`docs/kiro-sessions`](docs/kiro-sessions) holds the cleaned output of every Kiro CLI run: the requirements and design sessions, the 8 build steps of spec 1, the 11 steps of spec 2, the vibe fixes and a `ghost-hunter` session over MCP (`ghost-hunter-demo.log`) in which the agent calls `verify_chain`, `run_ghost_hunt` and `list_checks`, explains the bathroom ghost with ids, and refuses to delete a diary entry.

Result: **644 tests in 55 files, all green** (17 test files use fast-check property tests); `tsc --strict` clean; static production build. Spec 1: 60 of 60 tasks done; spec 2: 37 of 37 tasks done.

## Architecture

```mermaid
flowchart LR
  subgraph Browser["Browser (no backend, no account)"]
    UI["React UI<br/>Diary · Plan · Ghosts · Evidence · Checklist · Settings"]
    Diary["Hash-chained diary<br/>SHA-256, append-only"]
    Engine["Ghost engine<br/>4 deterministic rules"]
    Report["Evidence report<br/>A4 print / PDF"]
    IDB[("IndexedDB")]
    UI --> Diary --> IDB
    UI --> Engine
    Engine --> Report
  end
  Plans["Plan PDFs<br/>(pdf.js)"] --> UI
  Photos["Photos + EXIF<br/>(exifr)"] --> UI
  Checks["Checklist<br/>norm names, never values"] --> Engine
  Weather["Open-Meteo archive"] --> UI
  Export["Exported project JSON"] --> MCP["veridom-evidence<br/>MCP server (stdio, read-only)"]
  MCP --> Agent["Kiro agent ghost-hunter<br/>fs_read + MCP tools only"]
  MCP --> Power["Kiro power veridom-evidence<br/>skills explain-ghosts, contractor-letter<br/>for any Kiro agent"]
  Engine -. same pure modules .- MCP
```

## Limitations

- The demo is fictional sample data with Creative Commons photos; no real customer site is shown.
- The rules are deterministic and simple. "Missing evidence" counts any photo linked to the area as evidence; it does not look at what the photo shows.
- Data lives in one browser (IndexedDB). There is no sync between devices; export and import are the way to move a project.
- Dictation uses the browser's Web Speech API and works only in browsers that offer it (e.g. Chrome).
- The empty-project form asks for the site location once; there is no editor for it later.
- The Kiro power's MCP server paths are relative, so it works only when Kiro is started at this repo's root.
- Starting the Kiro CLI with the V3 engine rewrites the two agent files into its own format; the repo keeps the format the agents were built and tested with.
- The UI is in English with German construction terms. A German UI is planned for the Veridom module.

## Run it

```bash
npm install
npm run dev          # http://localhost:5173 → "Load demo project"
npx vitest run       # all tests
npm run build        # static dist/
npm run demo:build   # regenerate demo plans, project.json and EXIF-stamped photos
npm run mcp          # MCP server over stdio on the demo project
```

## Ask the evidence: MCP server and ghost-hunter agent

`mcp/server.ts` is a read-only [MCP](https://modelcontextprotocol.io) server named `veridom-evidence`. It speaks JSON-RPC 2.0 over stdio (one message per line), uses no SDK, and reuses the same pure modules as the app. It writes no file and changes nothing. Only `get_weather_history` uses the network (Open-Meteo).

| Tool | Returns |
|------|---------|
| `project_summary` | counts, diary date range, chain status, last hash |
| `verify_chain` | the result of the hash-chain verification |
| `run_ghost_hunt` | findings with labelled source ids and advice; filters `severity`, `areaId` |
| `get_diary_entry` | one entry by `entryId`, or the entries of one `date` |
| `list_checks` | the checklist with norm references (never values) and `ifMissed` advice |
| `get_weather_history` | Open-Meteo archive for a date (asks for approval: it uses the network) |

**In Kiro.** The workspace registers the server in [`.kiro/settings/mcp.json`](.kiro/settings/mcp.json), so Kiro (IDE and CLI) lists the six tools from the workspace root. The custom agent [`ghost-hunter`](.kiro/agents/ghost-hunter.json) can use only `fs_read` and these tools. It has no write or shell tool, and its prompt requires it to start with `verify_chain`, cite ids, say "no evidence" instead of guessing, and never state a norm value or a price.

```bash
kiro-cli chat --agent ghost-hunter   # then: "explain the ghost in the bathroom"
```

**As a Kiro power.** Install the power once and any Kiro agent can use it when the conversation is about the diary or a hidden defect:

```bash
kiro-cli powers install ./powers/veridom-evidence   # or IDE: Powers → Add Custom Power → Import power from a folder
kiro-cli chat   # then: "the plumber says the pipes under the bathroom screed are fine, draft a letter asking for the proof"
```

Start Kiro at the repo root: the server paths in the power's `mcp.json` are relative.

**Your own project.** The server reads `public/demo/project.json` by default. To read your project, export it from Settings and replace the last argument in `.kiro/settings/mcp.json` (and in the agent's `mcpServers`) with the path of the exported JSON file. A bare project JSON works too. The server re-reads the file when it changes, so a new export is picked up without a restart.

```bash
npx vite-node mcp/server.ts path/to/exported-project.json
```

A quick manual check:

```bash
printf '%s\n' \
  '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-06-18"}}' \
  '{"jsonrpc":"2.0","method":"notifications/initialized"}' \
  '{"jsonrpc":"2.0","id":2,"method":"tools/list"}' \
  | npx vite-node mcp/server.ts public/demo/project.json
```

Needs Node 20 or newer (WebCrypto and `fetch` as globals).

## Sources and credits

- Demo photos: Wikimedia Commons, CC BY-SA 4.0. Authors are listed in [`public/demo/CREDITS.md`](public/demo/CREDITS.md). The photos are sample data, not a real customer's site.
- Norms are referenced by name and edition only: ÖNORM EN 806-4:2010-07-15, DIN 4108-3:2024-03, OVE E 8101:2025-10-01.
- Weather: [Open-Meteo](https://open-meteo.com/) historical API.

## License

MIT
