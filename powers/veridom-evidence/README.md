# veridom-evidence power

Gives any Kiro agent read access to the evidence of a building project, and the rules for explaining it.

## What it bundles

- One MCP server, `evidence` (stdio), with six read-only tools: `project_summary`, `verify_chain`, `run_ghost_hunt`, `get_diary_entry`, `list_checks`, `get_weather_history`. Only `get_weather_history` uses the network (Open-Meteo).
- Two skills:
  - `explain-ghosts`: verify the hash chain, run the ghost hunt, explain each finding in plain language with ids, quote the check's advice, say "no evidence" instead of guessing, never state a norm value, a price or a cost estimate.
  - `contractor-letter`: draft (never send) a polite English and German letter that asks the contractor for the missing proof behind one finding.

The server reads `public/demo/project.json`. To read your own project, export it from the app (Settings) and replace the last argument in `mcp.json` with the path of the exported file.

## Install

Command line:

```bash
kiro-cli powers install ./powers/veridom-evidence
```

IDE: open the Powers panel, choose Add Custom Power, then Import power from a folder, and select `powers/veridom-evidence`.

## Start Kiro at the repo root

The server command is `npx vite-node mcp/server.ts public/demo/project.json`. These paths are relative to the workspace root, so start Kiro in the root of this repository (the folder with `package.json`). Run `npm install` there once so that `vite-node` is available.

## Rules the power follows

Every statement cites an id the tools return. No norm values, prices or cost estimates. The agent reads only, and the owner decides. See `.kiro/steering/evidence-rules.md`.
