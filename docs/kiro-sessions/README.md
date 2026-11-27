# Kiro CLI session logs

Cleaned output (colour codes removed) of every Kiro CLI run that built this project, in order. The agent's own words and tool calls are kept as they were.

| Log | What the run did |
|-----|------------------|
| `req.log`, `design.log`, `p0-2.log`, `p3.log` | Spec 1 (`.kiro/specs/ghost-hunter`): requirements in EARS, design, tasks, phases 0–3 |
| `step1.log` … `step8.log` | Spec 1, phases 4–12, driven by the `ghost-builder` agent |
| `spec2.log` | Spec 2 (`.kiro/specs/proof-and-polish`): requirements, design and tasks from the audit brief in `docs/brief-2-proof-and-polish.md` |
| `P1a.log` … `P4b.log` | Spec 2, phases P1–P4, driven by the `ghost-builder` agent |
| `vibe1.log` … `vibe4.log` | Vibe-coded fixes: one plain-language prompt each, no spec |
| `ghost-hunter-demo.log` | The `ghost-hunter` agent answering over the `veridom-evidence` MCP server |
| `power1.log` | Vibe prompt to `ghost-builder`: package the evidence tools and rules as the Kiro power `powers/veridom-evidence`, test first |
| `power-demo.log` | The default Kiro CLI agent (V3 engine), no custom agent: it activates the installed `veridom-evidence` power (`kiro_powers` → `activate`, then `readSkill contractor-letter`), verifies the chain, finds the bathroom ghost and drafts the contractor letter in English and German without sending anything |
| `power-demo-no-access.log` | The same request before the read-only tools were trusted: every tool call is denied, and the agent refuses to draft a letter from guessed ids |

The `ghost-builder` agent can only read and write files, so the run script appended the current `tsc --noEmit` and `vitest run` output to each prompt, and the agent's hooks ran the type-checker after file writes and the tests at the end of each run.
