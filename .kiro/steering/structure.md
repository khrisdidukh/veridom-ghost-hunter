---
inclusion: always
---

# Structure

```
src/
  domain/        types: Project, PlanSheet, Area, DiaryEntry, Photo, Check, Finding
  engine/        ghost rules (one file per rule) + runGhostHunt()
  diary/         hash chain, entry builder, corrections
  adapters/      storage (IndexedDB), exif, weather, speech
  ui/            screens: Diary, Plan, Ghosts, Evidence
public/demo/     bundled demo project (plan PDFs, photos, project.json)
tests/           unit + property-based tests
docs/            brief, demo data notes
```

- One rule per file in `src/engine/rules/`, each exporting `{ id, title, run(project): Finding[] }`.
- Every `Finding` has `sources: SourceRef[]` with at least one item.
