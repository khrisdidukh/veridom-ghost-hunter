---
inclusion: always
---

# Product: Veridom Ghost Hunter

Veridom (veridom.space) helps private homebuilders and renovators who are not construction professionals keep control of their build. This module adds two things:

1. **Bautagebuch (construction diary).** One entry per site day, spoken or typed: who was on site, what was done, weather, deliveries, problems, photos. Entries are append-only and hash-chained; a correction is a new entry that references the old one, never an edit.
2. **Ghost Hunter.** Compares the approved plan, the diary and the photos against a checklist of "check before it gets covered up" steps. A *ghost* is any of:
   - a deviation between what was built and the plan;
   - a required check before cover-up with no evidence (no photo, no diary line);
   - a contradiction between sources (photo date or content vs diary);
   - work recorded with no evidence at all.

## Users
- Primary: a private owner building a house or renovating an apartment in Austria.
- Secondary: their site manager or contractor, who can add entries but not delete them.

## Principles
- **No claim without evidence.** Every finding lists its sources (plan sheet + area, diary entry id, photo id). "No evidence" is a finding, never silence.
- **Never assert a norm value.** Checklists name the document, edition, issuer and review date; the app does not invent numbers.
- **The owner decides.** The app recommends what to check or fix now, while it is still cheap, and why.
- **Plain language.** The owner is not an engineer. German construction terms appear with an English explanation.

## Tone
Calm, precise, slightly eerie for the Kiroween theme (ghosts in the walls), never alarmist. Findings are facts with sources, not fear.
