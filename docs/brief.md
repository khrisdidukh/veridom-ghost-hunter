# Veridom Ghost Hunter + Bautagebuch — product brief (input for Kiro specs)

Owner: Khrystyna Didukh, founder of Veridom (veridom.space). Kiroween 2026, category Frankenstein + Best Startup Project.

## Problem
Private homebuilders and renovators are not professionals. Defects get covered up (screed over pipes, drywall over insulation, plaster over wiring) and surface years later as "ghosts": damp, cracks, cold walls, failed inspections. Disputes with contractors are lost because nothing was documented on the day the work was done. In Austria a daily construction diary (Bautagebuch) is common practice and ÖNORM B 2110 contracts expect documentation, but private builders keep it on paper or not at all. Vienna's Bauwerksbuch (§ 128a BO) is becoming mandatory electronically for older buildings: the evidence trail matters more every year.

## Two parts, one evidence base
1. **Bautagebuch (construction diary), revived.** Voice or text entry per day: who was on site, what was done, weather, deliveries, problems, photos. The agent structures it into a dated, append-only entry (hash-chained, so later edits are visible). Each entry links photos and the plan sheet/room it concerns.
2. **Ghost Hunter.** Compares three sources: the approved plan (PDF sheets, rooms, components), diary entries with photos, and a checklist of what must be checked before it is covered up. It reports "ghosts": a deviation from the plan, a missing check before cover-up, a photo that contradicts the diary, a step with no evidence. Every finding cites its sources (plan sheet + area, diary entry, photo) and says what to do now while it is still cheap to fix, with a rough cost of fixing now vs later.

## Frankenstein
Stitches incompatible things: a paper-era legal habit (the Bautagebuch), scanned architectural plans, phone photos with EXIF, weather history, building-norm checklists, and an LLM agent that is forbidden to assert anything without a source.

## Principles (from Veridom)
- Never assert a norm value; name the document, edition, issuer, source and review date.
- Every finding has evidence; "no evidence" is itself a finding.
- The owner decides; the app recommends.
- Austria first (German terms with English UI), Ukraine and California later.

## Demo
Public, clearly labelled sample data: one small house or apartment renovation, a plan set, ~20 diary days, ~30 photos with planted, realistic ghosts (missing vapour barrier photo before drywall, socket moved vs plan, screed poured with no pipe pressure-test entry, window installed without sealing-tape photo).

## Kiro usage to show (judging: Technological Implementation)
- Spec-driven: requirements.md (EARS), design.md, tasks.md for both parts.
- Steering: product.md, tech.md, structure.md, evidence-rules.md (no claim without source).
- Hooks: on diary save → re-run ghost check; on new photo → extract EXIF + link to plan room; on spec change → update tests.
- MCP: weather history, PDF/plan tools.
- Property-based tests: hash chain integrity, every finding has ≥1 source, no finding cites a missing source.
- Custom agent: "ghost-hunter" with a restricted toolset.

## Sources
- Vienna Bauwerksbuch, § 128a BO (WKO Wien explanations PDF).
- ÖNORM B 2110 (contract standard; paywalled, referenced not quoted).
