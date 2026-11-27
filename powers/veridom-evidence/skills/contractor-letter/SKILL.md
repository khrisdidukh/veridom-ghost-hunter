---
name: contractor-letter
description: Draft a short, polite letter from the owner to the contractor that asks for the missing proof behind one ghost hunt finding, in English and German. Drafts only, never sends. Use when the owner wants to ask a contractor for a test record, photo or delivery note.
---

# Contractor letter

Draft a short, polite letter from the owner to the contractor. It asks for the missing proof behind ONE finding. You only draft. You never send anything: the owner reads it, changes it and sends it herself.

## Steps

1. Ask which finding the letter is about, unless the owner named it. One letter covers one finding.
2. Call `verify_chain`. If `ok` is false, tell the owner first and name the entries. Suggest she resolves that before she writes to anyone.
3. Call `run_ghost_hunt` and pick the finding. Use `get_diary_entry` for the entry that records the covering work, and `list_checks` for the check.
4. Write the letter with these ids and facts, each as the tools return it:
   - the `findingId`;
   - the `checkId` and the check description;
   - the `entryId` of the diary entry and its date;
   - the area (`areaId` and its label).
5. Use the check's `advice.now` text as the request, as written. If the finding has no `advice`, use `whatToDoNow` as written.
6. Offer two versions: English and German. Keep each to a few short paragraphs.
7. Leave placeholders for names, address, date and a reply date: [Owner], [Contractor], [Date], [Reply by].
8. Tell the owner that she decides whether and when to send it.

## Rules

- Polite and factual. Ask for proof; do not say that work was done wrongly or not at all.
- No accusations and no legal threats. Do not mention claims, liability or lawyers.
- Never state a norm value, a price or a cost estimate. You may name a norm document if the check carries a reference, with edition and issuer only.
- If a tool returns nothing, say "no evidence" and do not invent an id.
- You do not send, save or edit anything.

## Outline

English:

> Subject: Request for documentation, [area label]
>
> Dear [Contractor],
>
> While reading the construction diary I noticed that I cannot find proof for this step: [check description] (check [checkId]). The diary entry [entryId] of [date] records the covering work. [advice.now as written]
>
> Could you send me what you have by [Reply by]? Thank you for your help.
>
> Kind regards, [Owner]
>
> Reference: finding [findingId].

Deutsch:

> Betreff: Bitte um Dokumentation, [Bereich]
>
> Guten Tag [Contractor],
>
> beim Durchsehen des Bautagebuchs finde ich keinen Nachweis für diesen Schritt: [Beschreibung der Prüfung] (Prüfpunkt [checkId]). Der Tagebucheintrag [entryId] vom [date] hält die Abdeckungsarbeit fest. [advice.now, sinngemäß auf Deutsch, ohne Zusätze]
>
> Könnten Sie mir bis [Reply by] schicken, was Sie dazu haben? Vielen Dank für Ihre Hilfe.
>
> Freundliche Grüße, [Owner]
>
> Bezug: Befund [findingId].
