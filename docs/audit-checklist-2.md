# Audit checklist 2 — proof and polish

Manual checks that file-only agents cannot do (design §17). Run each at **390 px** (phone, portrait) and **1440 px** (desktop) unless the line says otherwise. Use browser dev tools device mode, or a real phone for the first section. Write problems down with the screen, the width, and what you saw, then report them back.

This file covers Phase P1 (TP1.10). Sections for the later phases are added in TP3.9 and TP4.9.

## 0. Prepare

- [ ] `npm install`
- [ ] `npm run demo:plans` writes `public/demo/plan-ground-floor.pdf` and `public/demo/plan-electrical.pdf`.
- [ ] `npx tsc --noEmit` and `npx vitest run` are green.
- [ ] `npm run dev`, open the app, press "Load demo project".

Note: until TP2.7 and TP2.9 are done, the area polygons in `src/demo/demoData.ts` are the old ones, and `npm run demo:project` would write the new layout into `project.json`. Do not run `demo:build` before TP2.7. `demo:plans` alone is safe. After TP2.7, the Plan screen shows the new areas only when the demo data matches `scripts/demo-layout.mjs`; with the old data, areas will not line up with the new drawing. That is expected in this phase.

## 1. Plan PDFs (open both files in a PDF viewer)

Compare with design §6.

### A.01 Ground floor plan

- [ ] A4 landscape page, thin frame inset from the page edge.
- [ ] Thick outer walls, thinner inner walls, drawn as solid walls (not outlined boxes).
- [ ] Five door openings, each with a door leaf and a quarter-circle swing arc. All arcs open into a room and none leaves the building.
- [ ] Seven window marks (three thin parallel lines) in the outer walls: living room north, west and south; bedroom north; bathroom north; kitchen north and east.
- [ ] One dimension line below the building with 45° end ticks and the text `12.70 m`, centred.
- [ ] North arrow top right with an "N" above it, inside the frame.
- [ ] Title block along the bottom with four cells: the demo notice and project name; the sheet title; the sheet number `A.01`; "Scale 1:50" and the date.
- [ ] **No room name anywhere on the sheet.** No "Living room", "Bedroom", "Bathroom", "Kitchen" or "Hallway".
- [ ] No coloured room rectangles. Everything is walls, openings and annotations.
- [ ] Nothing sticks out of the building outline.

### A.02 Electrical plan

- [ ] Same wall geometry as A.01, in grey.
- [ ] Door and window openings appear as plain gaps. No door arcs, no window marks.
- [ ] One socket symbol (circle with a short stem) on the living-room **north** wall, near the west end.
- [ ] Two socket symbols on the bathroom **east** wall.
- [ ] Legend bottom left: "Socket / Steckdose".
- [ ] North arrow present. Title block shows `A.02` and "Electrical plan".
- [ ] No room name on the sheet.

## 2. Phone, 390 px

Use the live app with the demo loaded.

### Navigation

- [ ] The navigation is a bar fixed to the bottom with six items: Diary, Plan, Ghosts, Evidence, Checks, Settings. Icon above a short label on each.
- [ ] The bar sits clear of the home indicator (bottom safe-area padding). Check on a real phone or in device mode with a notch profile.
- [ ] A slim header at the top shows the logo, the name, and the "Demo — sample data" badge.
- [ ] No left rail is visible.
- [ ] A screen reader or the accessibility tree shows exactly one `nav` landmark.
- [ ] The last lines of every screen are not hidden behind the bar.

### Every screen: one column, no sideways page scroll

For each of Diary, Plan, Ghosts, Evidence, Checks, Settings, and the landing screen (after clearing site data):

- [ ] Content uses the full width in one column.
- [ ] The page itself does not scroll sideways. Swipe left and right to confirm.
- [ ] Tables, if any, scroll inside their own box.
- [ ] Long file names and hashes wrap and do not push the page wider.

### Ghosts

- [ ] Finding titles use the full width. No title wraps one word per line.

### Diary

- [ ] The screen shows the entry list first.
- [ ] Choosing an entry or "New entry" shows the detail alone, with a "← All entries" button that returns to the list.

### Tap targets

- [ ] Buttons, tab-bar items, links styled as buttons, inputs, selects and checkboxes are at least 44 × 44 px. Check with the element inspector on a sample of each.
- [ ] Neighbouring controls have at least 8 px between them. Try the zoom buttons and the tab bar with a thumb.

## 3. Plan screen, both widths

### Fit to width

- [ ] Opening a sheet shows the whole drawing, right edge included. Nothing is cut off.
- [ ] No horizontal scrollbar at zoom "Fit".
- [ ] Resize the window from 1440 px down to 390 px with the sheet open. The sheet follows the container width and stays fully visible.
- [ ] Rotate the phone, or switch device mode to landscape. The sheet refits.
- [ ] Open the area panel (click a room). The sheet refits to the narrower container and does not clip.

### Zoom

- [ ] Steps are Fit, 150 %, 200 %, 300 %. The label shows the current step.
- [ ] "−" is disabled at Fit. "+" is disabled at 300 %. "Fit" is disabled at Fit.
- [ ] Above Fit the sheet scrolls sideways inside its own box. The page does not.
- [ ] The PDF stays sharp at 300 % (no blur), on a high-DPI screen if you have one.

### Overlay and labels

- [ ] Each area covers the right room of the new drawing at Fit, 150 % and 300 %. (Needs the demo data of TP2.7; see the note in section 0.)
- [ ] Exactly one label per area. No second label from the PDF behind it.
- [ ] Labels use the short text: "Living room", "Bedroom", "Bathroom", "Kitchen", "Hallway" on A.01; "Sockets" and "Outlets" on A.02.
- [ ] Labels are readable: no heavy outline, only a thin halo. Text size looks between 7 and 12 px on screen.
- [ ] Label text is centred in its room.
- [ ] Clicking a room highlights it with a stronger outline.
- [ ] The grid pattern shows behind the sheet. The sheet itself is white.

## 4. Theme and focus (spot checks)

- [ ] Press Tab through the Diary screen. Every control shows a visible focus ring.
- [ ] Headings use the serif face. Body text uses the sans face. No font file is downloaded (network tab shows none).
- [ ] Text is readable on every surface. Dim text is still legible on the dark background.

## Report

Send back, per problem: screen, width, what you expected, what you saw, a screenshot if you can. Also report the `tsc` and `vitest` output.
