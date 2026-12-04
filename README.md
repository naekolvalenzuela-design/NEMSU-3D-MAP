# NEMSU Cantilan 3D Campus Navigator
A web-based interactive 3D map for new students and visitors of NEMSU Cantilan Campus.

## How to run (no install, no internet needed)
1. Unzip the folder.
2. Double-click `index.html` (Chrome, Edge, Firefox or Safari).
   - Or in VS Code: right-click `index.html` → *Open with Live Server*.

No libraries, CDN or build step: the 3D engine is plain JavaScript + Canvas.

## What's new in this version
- ONE merged layout: your hand-drawn *Layout 1* + *Continuation of Layout 1* (shifted so the AVC Building lines up), with Gates 1, 2, 4, 5, 6, the overpass over the main road and the open court.
- 🚶 **First-person walk view** with an on-screen joystick (forward / backward / left / right). Keyboard: W A S D or arrows, Q / E to turn. Drag to look around. Tap a building (or the "near" chip) to read its description.
- **Hide / show** buttons for the buildings list (arrow on its edge) and for the search bar (🔍 button).
- **Gates and walls**: gate arches at Gates 1, 2, 4, 5, 6 and walls from your sketches.
- Gravel ground (campus floor and the GROUND field).
- Blue + gold theme taken from your banner (BASIS_INTERFACE).

## Update (gates from your Street View screenshots)
- Gate 1: blue WELCOME arch, dark university sign wall, stone-clad pier. Gate 4: red SDS gate, red pillars, picket fence, wooden guard post. Gate 5: tan pillars, light-blue gate, grey pergola, stone guard house. Gates 2 and 6: plain blue steel gate. Edit via `style` in `NEMSU.GATES` (`welcome | red | tan | blue`).
- Gate 1 is the MAIN GATE (WELCOME arch); the Walk view and the first tour step start there. Gate 2 is the overpass gate.
- Every gate (1, 2, 4, 5, 6) now has a wall on both sides with an opening for the gate (edit the list just above `EXTRA_ARCHES` in `js/data.js`).
- The extra small gate in the south wall (in front of the Science side) was removed; the wall gap stays open.
- Search: the X button clears the text, closes suggestions and drops the selected building.

## Update (walk view)
- Walk view has two cameras: first person (no joystick; W A S D / arrows to move, Q E to turn, drag to look) and third person (camera behind a walking avatar, joystick shown). Switch with the 🎥 button or the V key.
- In walk view buildings never lift or sway: the building under the cursor is only highlighted, and the head-bob was removed.
- The caption in front of the DGTT Building now reads PATHWAY.
- Electrical Electronics Tech is aligned in the same row as Automotive Technology.

## Update (Dec 4: lag, gates, draw order)
- 3rd-person walk is about 100x faster to draw: the camera pull-in test was re-run for every projected point (about 52,000 times per frame). It is now computed once per frame, and fence panels / buildings that are behind or beside the camera are skipped.
- Gates: by day the leaves open INWARD (campus side, set per gate with `inward` in `NEMSU.GATES`: +1 = campus is toward +y, -1 = toward -y), never out onto the road. At night (night mode) every gate is shut across its door and cannot be walked through.
- Buildings near the avatar keep a stable draw order, so neighbouring buildings no longer swap overlap while you walk.

## Update (opening question)
- On opening, after the animated WELCOME title, the question "Do you want to explore the NEMSU Cantilan Campus?" types in with Yes / No buttons. The page no longer closes by itself or by clicking anywhere.
- Yes (or Enter) opens the map. No shows a "Thank you for visiting" screen and tries to close the tab (browsers only allow that for tabs opened by a script, so the goodbye screen is the fallback); "Open the site again" reloads it.

## Files
- `index.html` – page structure
- `css/style.css` – design (day/night, mobile bottom sheet)
- `js/data.js` – **everything you edit**: buildings, positions, photos, descriptions, offices, hours, roads, tour steps, facilities
- `js/engine.js` – 3D renderer, camera fly-to, routing
- `js/app.js` – sidebar, search, cards, directions, tour
- `assets/` – logo, layout reference map, building photos

## Edit guide (js/data.js)
- Move / resize a building: change `x, y, w, h, rot`. Coordinates are in pixels of the layout map.
- Positions are in SKETCH pixels, multiplied by `K`. Continuation-sheet buildings use `E(...)`, which shifts them by (+1960, +160).
- Parking has been removed (the unlabeled block is plain gravel). IGP buildings are not in the layout, so they are not on the map.
- Male Dormitory was placed under the DGTT as on the banner.
- Descriptions, offices, rooms and office hours are SAMPLE text – please correct them.
- `NEMSU.TOUR` is the Freshman Guide: one object per step (`title`, `tip`, `target`, `zoom`).
- `NEMSU.FACILITIES` holds restroom / canteen / ramp / waiting-area points (sample positions).
- `NEMSU.WALKS` are the walkways used by "Get directions" (and drawn as light paths). `over:true` = overpass.

## Controls
Drag = pan · Right-drag or Shift-drag = rotate/tilt · Wheel = zoom · Esc = deselect / close
Share link format: `index.html#b=<building-id>` (e.g. `#b=library`).

## Boundary fence (latest)
The red-pillar / white-picket fence from the Street View screenshot now runs up to every gate and around both compounds.
- Drawn in `js/engine.js` (`fencePanels` / `drawFencePanel`): red pillars with caps, dark-red plinth, red rail, white pickets.
- Fence routes are the `NEMSU.WALLS` lists in `js/data.js` (sketch px). Edit or delete a `line([...])` there to move or remove a piece; gaps = openings.

## Fence, gates and overpass (latest fix)
- ONE clean boundary fence: north front y=924, south front y=1056, back y=1730, sides x=-40 / 2380 / 4140 (sketch px). It is built by `fenceRun()` at the bottom of `js/data.js`; the only openings are the gates (Gates 1, 2, 4, 5, 6), cut to each gate's real width (`GATE_GAP`). The old duplicate walls and the loose gaps are gone.
- Every gate now stands exactly on the fence line. Gate 2 (Overpass) is beside DBM Building 2, on walkway x=1285. Gate 5 is on walkway x=1800, Gate 4 on x=540.
- Admin Office moved down 25 px so it no longer sits on the sidewalk / fence. Nothing touches or crosses the fence now.
- Entrance signage "NORTH EASTERN MINDANAO STATE UNIVERSITY" beside Gate 1 (east of the WELCOME arch = on your LEFT when you face the gate from the road; dark stone wall with arched blue-trimmed top and seal, like the real sign); it is also written on the ground in the flat top-down map.
- Overpass: the fence runs continuously underneath the deck; the deck is always drawn over it (2D and 3D), and you can walk up the stairs and across the deck without the fence blocking you.
- Walk view glitch fix: fence, gates, trees, buildings, avatar and overpass are now sorted with one common distance scale, so walls/buildings no longer flicker or swap in front of each other.

## Update (3rd person, mini map, gates)
- Walk view (esp. 3rd person): building design is now FIXED. Windows, stripes, floor slabs and shadows are always drawn (no pop-in/out with distance), no hover/selection colour change in 3rd person, and building name labels depend on how far the avatar is, not on camera zoom.
- Tap the mini map in Walk view -> the WHOLE campus map shows immediately (north up, all building numbers, gates, fence, route, your arrow). Tap again or press Esc to close.
- "WELCOME" is painted on the arch header itself (north face, south face, and on top in the flat map) so it never moves around.
- Entrance signage: all words (seal, NORTH EASTERN MINDANAO, STATE UNIVERSITY, CANTILAN CAMPUS) are fitted inside the wall.
- Gates: the fence now joins every gate's side walls / sign wall / guard house. The ONLY opening is the door between the two pillars (`GATE_GAP`, `GATE_SKIP`, `GATE_SOLIDS` in `js/data.js`); you can't walk through anything else.

## Update (circle map, sign letters, gym roof)
- Mini map tapped = whole campus in a CIRCLE about 1/4 of the screen width. Drag to move the map inside the circle, wheel / two-finger pinch to zoom, tap (without dragging) or Esc to close.
- Entrance signage and the WELCOME letters are drawn with a big font scaled down, so letters never touch or overlap; all words fit inside the wall.
- 3rd person walk view: the CCA Gymnasium roof (and the covered Open Court roof) is see-through, showing the floor and inner walls.

## Update (avatar, map, trees, sign)
- Avatar: realistic human figure (proportions, shading, face, hair, shoes). New **Outfit / uniform** choices: Casual, **NEMSU uniform** (white shirt, plaid skirt + tie for girls, black slacks for boys, ID lace) and **Criminology uniform** (blue shirt, black tie, epaulettes, pockets, belt with gold buckle, cap on/off). The Avatar menu has an **✕ Exit** button (or press Esc).
- Enlarged map now opens on the LEFT side of the screen and is sized to fit phones.
- Trees redrawn as realistic trees (bark trunk, branches, layered leaf crown, ground shadow).
- Entrance signage: each letter is placed in true perspective and clipped to the sign wall, so lines no longer overlap.
- WELCOME lettering is now on the road-side (north) face only, drawn letter by letter in perspective and clipped to the arch header.

## Update (walk view fixes)
- Roofs are solid in 3rd person (the see-through gym/court roof only appears while you stand under it) and the horizon haze band that blurred roofs/walls was removed.
- The avatar no longer clips into buildings: it is drawn in front of every building that is not between the camera and the avatar, and the 3rd-person camera is pulled in so it never goes inside a wall.
- The entrance sign wall and gate parts are now sorted by their whole length, so the rooms building (Internet Laboratory / RFID) no longer overlaps the sign beside the gate.
- Criminology uniform: no ID lace; the ID card is clipped on the left chest pocket.
- All gates are OPEN (leaves swung inward against the pillars).
