---
inclusion: always
---

# Structure

```
src/
  domain/        types: Project, PlanSheet, Area, DiaryEntry, Photo, Check, Finding; emptyProject
  engine/        ghost rules (one file per rule) + runGhostHunt()
  diary/         hash chain, entry builder, corrections, tamper test, chain marks
  adapters/      storage (IndexedDB), exif, weather, speech, clipboard
  report/        buildReport(): pure model of the evidence report
  demo/          demo project builder (demoData.ts) and photo credits
  ui/            screens: Landing, Diary, Plan, Ghosts, Evidence, Checklist, Settings, Report
mcp/             read-only MCP server `veridom-evidence` (stdio, no SDK): server, protocol, tools, schema, framing, projectProvider, version
scripts/         demo generators (demo-layout, plan-draw, generate-plans, generate-project, prepare-photos)
public/demo/     bundled demo project (plan PDFs, photos, project.json, photo-manifest.json, CREDITS.md)
tests/           unit + property-based tests, one folder per area (incl. mcp/, agents/)
docs/            brief, audit checklists, demo data notes
.kiro/
  agents/        ghost-builder (builds the app), ghost-hunter (reads the evidence, read-only)
  settings/      mcp.json (workspace registration of veridom-evidence)
```

- One rule per file in `src/engine/rules/`, each exporting `{ id, title, run(project): Finding[] }`.
- Every `Finding` has `sources: SourceRef[]` with at least one item.
- `mcp/` and `src/report/` import only pure modules (`domain`, `engine`, `diary`, `ui/**/*View.ts` helpers). `mcp/` has no write path; only `get_weather_history` uses the network, through the weather adapter.
- Demo walls, openings, sockets and areas are defined in `scripts/demo-layout.mjs` only.
