# NIGHT MEDEVAC — Searchlight Rescue over a Flooded City

A make.fun **best-flight-game-20261126-0057** entry (variant 7, for the FINAL).
A 3D three.js rescue helicopter flying night medevac sorties over a flooded
city. Callsign MEDEVAC 7. Radio: FLOOD CONTROL · MARA.

## The game

The city is drowning. Five patients wait on five rooftop helipads, and the
flood water rises on a 05:00 clock — the Ferry Terminal (roof 22 m) goes
under first. The loop, per rescue:

1. **SWEEP** the searchlight cone to find the patient (only visible inside
   the cone — the cone is the core verb).
2. **HOVER** steady over the helipad (pad offset < 12 m, height 4–16 m,
   speed < 6 kt — the hover check reads live).
3. **WINCH** down (SPACE) — the cable pays out, the patient comes aboard.
4. **CARRY** them to St Mary's Hospital.
5. **DELIVER** (SPACE over the hospital H).

Scoring (single source of truth, `game/src/missions.js`): FIND +1000 ·
PATIENT ABOARD +4000 · DELIVER +5000 · CLEAN HOVER +1000. A clean rescue
is 11,000; five rescues total 55,000. Stars: 1 per rescue + 1 clean hover
+ 1 delivered with the flood clock above 60 s — 3 per rescue, 15 total.

## Depth (the SQUALL LINE devices, adapted)

- Multi-part stage goals with a visible checklist per rescue.
- A global countdown with stakes: the flood (05:00, water +0.08 m/s).
- A BINGO-fuel decision: DIVERT TO ST MARY'S / PRESS ON.
- A second decision: flood rising — CLIMB CLEAR / WINCH NOW.
- Turnaround pick-1-of-3 refits: WIDE SEARCHLIGHT / EXTRA FUEL TANKS /
  HEAVY HOIST (+500 per deliver).
- Damage that turns flying into decisions: airframe from hard landings,
  rotor wash, cable state, patient condition; a ditch in the flood ends it.
- A flight recorder + hover plan + incident log (real flown measures).
- A named radio character: FLOOD CONTROL · MARA, with a readable radio log.
- A flooded-city chart (rooftops + clearances + water level + route) and a
  full gauge panel: airspeed / altitude / heading / fuel / rotor / winch /
  flood level.
- A huge earned score + progress: RESCUED n/5 · STARS n/15 · BEST.

## Structure

- `game/index.html` — HUD, screens, panel (stencil/mono flight-manual type).
- `game/src/main.js` — bootstrap, loop, input, the `__kit` staging API.
- `game/src/state.js` — the single source of truth for every number shown.
- `game/src/flight-model.js` — helicopter model + the six rooftop helipads.
- `game/src/helicopter.js` — MEDEVAC 7: rotor, searchlight cone + spotlight,
  winch cable + hook.
- `game/src/terrain.js` — the flooded city: water that rises, lit towers,
  six helipads, drowning streetlights.
- `game/src/missions.js` — the 5-rescue campaign, scoring, decisions, refits.
- `game/src/hud.js`, `game/src/instruments.js`, `game/src/chart.js`,
  `game/src/radio.js`, `game/src/screens.js`, `game/src/recorder.js`,
  `game/src/saves.js`, `game/src/camera.js`, `game/src/audio.js`.
- `game/vendor/three.module.min.js` — vendored three.js (no network).
- `capture.mjs` — flies two real rescues headlessly, stages the 4 shots,
  writes `screenshots/` + `contact-sheet.jpg` + `checks.json`.
- `main.ts` — builds the dossier (`dossier.json`) for the grader.

## Controls

W/S collective (climb/descend) · arrows fly · A/D yaw · SPACE winch/deliver ·
C camera (chase/cockpit/tower) · 1/2 answer the decision · V debrief ·
M pilot log · P pause · R restart · mouse drag steers.

## Verify

```sh
node capture.mjs   # 31+ checks, 0 failures; writes screenshots/ + checks.json
node serve.ts      # play at http://localhost:8080
```

## Numbers (flown, not staged)

Two real rescues flown headlessly by `capture.mjs` — the verified flown
record for this build (HEAD b11e241):

- **RESCUED 2/5 · score 22,000 · STARS 6/15 · flight 1:19–1:20.**
- **Rescue 1 — Riverside Tower: 11,000** (FIND 1,000 + PATIENT ABOARD
  4,000 + DELIVER 5,000 + CLEAN HOVER 1,000).
- **Rescue 2 — Market Hall: 11,000** (same clean-rescue breakdown).
- **Fuel 30.6% at cover** — BINGO banner live on the cover shot.
- **Flood clock 03:41 at cover** (counting down from 05:00).

The cover, night, proof and title shots (`screenshots/01-cover.jpg`
through `04-title.jpg`) all show the same flown record. Raw values are
in `checks.json`; any rounding in this README is noted there.
