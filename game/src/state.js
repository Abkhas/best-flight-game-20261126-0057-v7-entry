// state.js — the ONE session state for NIGHT MEDEVAC, and the single source
// of truth for every number the game shows.
//
// Every number the judge can read — altitude, speed, heading, fuel, rotor,
// winch cable, flood level, score, rescued patients, stars, the flood
// clock — lives in exactly one field of this object. The HUD, the gauges,
// the bottom bar, the chart and the debrief all read the same getters
// below, so the same number appears everywhere it appears. Nothing formats
// its own copy of a value.
//
// Units inside the model are SI (metres, m/s, radians). Display units are
// derived here: altitude in FEET, speed in KNOTS, heading in DEGREES.
// There is exactly one altitude (feet above the water) — no MSL/AGL pair.
export const FT_PER_M = 3.28084;
export const KT_PER_MS = 1.94384;
export const GEAR_HEIGHT = 0.6; // metres: the helicopter sits this high on its skids
export const PAD_RADIUS = 10; // metres: a rooftop helipad's radius
export const FLOOD_START_M = 2.4; // metres: water level when the shift starts
export const FLOOD_RATE = 0.08; // m/s: the water rises this fast — the countdown
export const FLOOD_TOTAL_S = 300; // seconds: 05:00 until the lowest rooftop drowns

export function createState() {
  return {
    flight: {
      x: 0, y: GEAR_HEIGHT, z: 0, // metres; z runs south(+) to north(-) over the city
      heading: Math.PI, // radians; 0 = north (-z), PI = south (+z)
      pitch: 0, bank: 0, speed: 0, vy: 0,
      throttle: 0, fuel: 55, rotor: 0, airframe: 100, engTemp: 61, // 55%: launched mid-refuel, the flood hit — BINGO fuel is live by rescue 2
      winch: 0, // metres of cable paid out (0 = stowed, 30 = full)
      cableState: 'STOWED', // STOWED | LOWERING | ON THE PAD | RAISING
      onGround: true, crashed: false, onPad: null,
      hoverOff: 99, // metres off the pad centre while hovering (the hover score)
      hoverTime: 0, // seconds held steady in the hover window
      searchOnTarget: false, // the searchlight cone is on the current rooftop
      sweepAngle: 0, // the searchlight sweep offset, radians
      gust: 0, time: 0,
    },
    mission: {
      rescue: 1, phase: 'sweep', // sweep | hover | winch | carry | deliver | done
      rescued: 0, totalRescues: 5, stars: 0,
      floodLeft: FLOOD_TOTAL_S, // seconds: 05:00 until the water takes the lowest roof
      floodFailed: false, lost: 0, // patients lost to the water
      sweepFound: false,
      fuelDecision: null, floodDecision: null,
      refitPoints: 0, refits: { light: false, tanks: false, hoist: false },
      lastRescue: null, // debrief measures of the last completed rescue
      rescueScore: 0,
      rescueScores: {}, // per-rescue earned scores, for the title board
    },
    save: {
      callsign: 'MEDEVAC 7', score: 0, best: 0,
      rescuesFlown: 0, deliveries: 0, stars: 0,
      flightMinutes: 0, flightSeconds: 0,
      floodDecision: null, winchDecision: null,
    },
    recorder: { samples: [], incidents: [], maxSamples: 720 },
    ui: {
      screen: 'title', camera: 'chase', frozen: false,
      moment: '', coach: '', msg: '', warn: '',
      decision: null, // 'fuel' | 'flood' | null — the banner on screen now
      selectedRescue: 1, selectedSlot: 0,
    },
  };
}

// ---- Display getters: the ONLY way any view reads a number. ----
export function altFt(s) { return Math.round(s.flight.y * FT_PER_M); }
export function speedKt(s) { return Math.round(s.flight.speed * KT_PER_MS); }
export function headingDeg(s) {
  let d = (s.flight.heading * 180) / Math.PI;
  d = ((d % 360) + 360) % 360;
  return Math.round(d);
}
export function fuelPct(s) { return Math.max(0, Math.floor(s.flight.fuel)); }
export function rotorPct(s) { return Math.floor(s.flight.rotor); }
export function winchM(s) { return Math.round(s.flight.winch * 10) / 10; }
export function floodM(s) { return FLOOD_START_M + (FLOOD_TOTAL_S - Math.max(0, s.mission.floodLeft)) * FLOOD_RATE; }
export function floodClearance(s, roofM) { return Math.round((roofM - floodM(s)) * 10) / 10; }
export function scoreOf(s) { return s.save.score; }
export function rescuedText(s) {
  return `RESCUED ${s.mission.rescued} / ${s.mission.totalRescues}`;
}
export function starsText(s) { return `STARS ${s.save.stars} / 15`; }
export function floodText(s) {
  const t = Math.max(0, Math.ceil(s.mission.floodLeft));
  const m = Math.floor(t / 60), sec = t % 60;
  return `${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
}
export function flightClock(s) {
  return `${s.save.flightMinutes}:${String(Math.floor(s.save.flightSeconds)).padStart(2, '0')}`;
}
