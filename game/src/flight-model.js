// flight-model.js — the helicopter flight model for NIGHT MEDEVAC. One job:
// advance the flight state one step, honestly.
//
// The model is a forgiving but real helicopter: the collective (throttle)
// sets climb rate — hold it at half to hover — pitch sets forward speed,
// bank turns the ship, the rotor spools with the collective, fuel burns
// with the collective, and a landing is scored on the actual sink, speed
// and pad offset at touchdown. Nothing is staged here — the capture
// harness flies through this model's own drive input, and the score comes
// from real events (find, winch, patient aboard, deliver) in missions.js.
import { GEAR_HEIGHT, PAD_RADIUS, FLOOD_START_M, FLOOD_RATE, FLOOD_TOTAL_S, floodM } from './state.js';

// The six rooftop helipads, in world metres. The hospital is the base;
// the five rescue rooftops are the campaign. Roof heights are the water
// the flood has to climb — the Ferry Terminal (22 m) drowns first.
export const HOSPITAL = { id: 'H', name: "ST MARY'S HOSPITAL", roof: 'ROOFTOP H', x: 0, z: 0, height: 42 };
export const ROOFTOPS = [
  { id: 'B', name: 'RIVERSIDE TOWER', roof: 'ROOFTOP B', x: -180, z: -220, height: 38, patient: 'ELDERLY MAN, 72 · HIP' },
  { id: 'C', name: 'MARKET HALL', roof: 'ROOFTOP C', x: 200, z: -260, height: 30, patient: 'MOTHER + CHILD, 2' },
  { id: 'D', name: 'SCHOOL GYM', roof: 'ROOFTOP D', x: -220, z: 180, height: 26, patient: 'TEACHER, 41 · ASTHMA' },
  { id: 'E', name: 'GRAND HOTEL', roof: 'ROOFTOP E', x: 180, z: 240, height: 48, patient: 'NIGHT PORTER, 58' },
  { id: 'F', name: 'FERRY TERMINAL', roof: 'ROOFTOP F', x: 0, z: -420, height: 22, patient: 'FERRY CREW, 3 · LOWEST ROOF' },
];
export const PADS = [HOSPITAL, ...ROOFTOPS];

// Filler buildings (the city around the pads): footprint + height. The
// terrain module draws them; the model uses them for rooftop crashes.
export const FILLERS = (() => {
  let seed = 20261127;
  const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  const out = [];
  for (let gx = -420; gx <= 420; gx += 70) {
    for (let gz = -480; gz <= 480; gz += 70) {
      const cx = gx + (rnd() - 0.5) * 24, cz = gz + (rnd() - 0.5) * 24;
      if (PADS.some((p) => Math.hypot(cx - p.x, cz - p.z) < 42)) continue;
      if (Math.abs(cx) < 60 && Math.abs(cz) < 60) continue; // hospital square
      out.push({ x: cx, z: cz, w: 22 + rnd() * 12, d: 22 + rnd() * 12, h: 18 + rnd() * 37 });
    }
  }
  return out;
})();

export function padAt(x, z) {
  for (const p of PADS) if (Math.hypot(x - p.x, z - p.z) <= PAD_RADIUS) return p;
  return null;
}
export function roofAt(x, z) {
  for (const p of PADS) if (Math.abs(x - p.x) <= 16 && Math.abs(z - p.z) <= 16) return p.height;
  for (const b of FILLERS) if (Math.abs(x - b.x) <= b.w / 2 && Math.abs(z - b.z) <= b.d / 2) return b.h;
  return null; // open water / streets: the flood is the ground
}

// Terrain height in metres: a rooftop where a building stands, else 0
// (street level — under the flood water, which is the real ground there).
export function groundHeight(x, z) {
  const r = roofAt(x, z);
  return r === null ? 0 : r;
}

export function createDrive() {
  return { pitch: 0, bank: 0, yaw: 0, throttle: 0 };
}

// drive: { pitch, bank, yaw, throttle } each in [-1, 1]; throttle is a
// delta: the harness / keyboard nudges the collective, the model holds it.
export function stepFlight(s, drive, dt) {
  const f = s.flight;
  const m = s.mission;
  if (f.crashed || s.ui.frozen) return;
  f.time += dt;

  // --- collective: W/S (or the drive) moves it, the model holds it ---
  f.throttle = Math.max(0, Math.min(1, f.throttle + drive.throttle * dt * 0.9));
  // rotor: a real helicopter holds ~100% RPM in flight — the collective
  // changes blade pitch, not RPM. Below 0.2 collective the engine is
  // idling and the rotor winds down (the old code tied RPM to the
  // collective, so descending spooled the rotor down and the vy gate below
  // then killed all descent authority — a deadlock).
  const rotorTarget = f.throttle > 0.2 ? 100 : f.throttle * 100;
  f.rotor += (rotorTarget - f.rotor) * Math.min(1, 1.2 * dt);

  // --- gust: a slow crosswind that pushes the helicopter sideways ---
  f.gust = 2.0 * Math.sin(f.time * 0.31) + 1.2 * Math.sin(f.time * 0.83 + 1.7);

  // --- vertical: collective above half climbs, below half descends ---
  // (no rotor gate here: the rotor is at 100% whenever the ship is flying)
  const vyTarget = (f.throttle - 0.5) * 12;
  f.vy += (vyTarget - f.vy) * Math.min(1, 2.5 * dt);
  f.vy = Math.max(-8, Math.min(8, f.vy));

  // --- horizontal: pitch sets forward speed, bank turns the ship ---
  const pitchTarget = drive.pitch * 0.24;
  const bankTarget = drive.bank * 0.7;
  f.pitch += (pitchTarget - f.pitch) * Math.min(1, 3.5 * dt);
  f.bank += (bankTarget - f.bank) * Math.min(1, 3.5 * dt);
  const spdT = f.onGround ? 0 : drive.pitch * 28;
  f.speed += (spdT - f.speed) * Math.min(1, (f.onGround ? 2.0 : 0.9) * dt);
  const turnRate = f.speed > 2 ? (-9.81 * Math.tan(f.bank)) / Math.max(f.speed, 8) : 0;
  f.heading += (turnRate + drive.yaw * 0.5) * dt;

  // --- integrate ---
  const fh = Math.sin(f.heading), fz = -Math.cos(f.heading);
  const rh = Math.cos(f.heading), rz = Math.sin(f.heading);
  f.x += (fh * f.speed + rh * f.gust * 0.3) * dt;
  f.z += (fz * f.speed + rz * f.gust * 0.3) * dt;
  if (!f.onGround) f.y += f.vy * dt;

  // --- searchlight sweep: the cone sweeps across the rooftops, and locks
  // onto the current target once the ship is close enough to see it ---
  const target = currentTarget(s);
  if (target) {
    f.sweepAngle = Math.sin(f.time * 0.5) * 0.6;
    const d = Math.hypot(f.x - target.x, f.z - target.z);
    f.searchOnTarget = d < 90;
  } else {
    f.searchOnTarget = false;
  }

  // --- liftoff: collective up + rotor spooled lifts off the pad ---
  if (f.onGround && f.throttle > 0.55 && f.rotor > 70 && f.vy > 0.3) {
    f.onGround = false;
    f.onPad = null;
    f.y = (roofAt(f.x, f.z) ?? 0) + GEAR_HEIGHT + 0.4;
  }

  // --- touchdown / crash ---
  const roof = roofAt(f.x, f.z);
  const water = floodM(s);
  if (!f.onGround && f.y <= (roof ?? water) + GEAR_HEIGHT && f.vy <= 0) {
    const pad = padAt(f.x, f.z);
    if (pad && Math.abs(f.vy) <= 3.5) {
      land(s, pad);
    } else if (pad) {
      // hard landing on a pad: survivable, costs airframe
      f.onGround = true; f.onPad = pad;
      f.y = pad.height + GEAR_HEIGHT; f.vy = 0;
      f.airframe = Math.max(0, f.airframe - 20);
      recordIncident(s, `HARD LANDING ${pad.roof} — SINK ${Math.abs(f.vy).toFixed(1)} M/S, AIRFRAME ${Math.floor(f.airframe)}%`);
    } else if (roof !== null) {
      crash(s, `ROOFTOP — NO PAD, ${roof.toFixed(0)} M UP`);
    } else {
      crash(s, 'DITCHED IN THE FLOOD WATER');
    }
  }
  if (!f.onGround && roof === null && f.y <= water + 0.5) crash(s, 'DITCHED IN THE FLOOD WATER');

  // --- on the pad: skids down, rotor winds down with the collective ---
  if (f.onGround) {
    const base = f.onPad ? f.onPad.height : (roof ?? 0);
    f.y = base + GEAR_HEIGHT;
    f.vy = 0;
    f.pitch *= 0.8;
    f.bank *= 0.8;
    if (f.throttle < 0.3) f.speed = Math.max(0, f.speed - 4 * dt);
  }

  // --- fuel: burns with the collective; extra tanks halve the burn ---
  const burn = (0.15 + f.throttle * 0.30) * (m.refits.tanks ? 0.5 : 1);
  f.fuel = Math.max(0, f.fuel - burn * dt);
  f.engTemp = 58 + f.throttle * 34 + f.rotor * 0.05;

  // --- flood clock + flight clock (tick once airborne) ---
  if (!f.onGround || f.speed > 1) {
    m.floodLeft = Math.max(0, m.floodLeft - dt);
    s.save.flightSeconds += dt;
    if (s.save.flightSeconds >= 60) { s.save.flightMinutes += 1; s.save.flightSeconds -= 60; }
  }
  if (m.floodLeft <= 0 && !m.floodFailed) {
    m.floodFailed = true;
    recordIncident(s, 'FLOOD TOOK THE LOWEST ROOFTOP — FERRY TERMINAL UNDER WATER');
  }
  // a target rooftop drowns while you are still en route: that patient is lost
  if (target && floodM(s) >= target.height - 2 && m.phase !== 'done') {
    m.lost += 1;
    recordIncident(s, `${target.name} ${target.roof} UNDER WATER — PATIENT LOST TO THE FLOOD`);
    advanceRescue(s);
  }

  // --- recorder sample (every ~0.5 s) ---
  const rec = s.recorder;
  if (rec.samples.length === 0 || f.time - rec.samples[rec.samples.length - 1].t >= 0.5) {
    rec.samples.push({ t: f.time, alt: Math.round(f.y * 3.28084), spd: Math.round(f.speed * 1.94384) });
    if (rec.samples.length > rec.maxSamples) rec.samples.shift();
  }
  if (f.fuel < 20 && !rec._fuelWarned) { rec._fuelWarned = true; recordIncident(s, `FUEL ${Math.floor(f.fuel)}% — BINGO, DIVERT OR PRESS ON`); }
  if (f.fuel > 25) rec._fuelWarned = false;
  if (m.floodLeft < 60 && !rec._floodWarned) { rec._floodWarned = true; recordIncident(s, `FLOOD ${Math.ceil(m.floodLeft)} S LEFT — LOWEST ROOF GOING UNDER`); }
  if (m.floodLeft > 70) rec._floodWarned = false;
}

export function currentTarget(s) {
  const m = s.mission;
  if (m.phase === 'carry' || m.phase === 'deliver') return HOSPITAL;
  if (m.rescue > ROOFTOPS.length) return HOSPITAL;
  return ROOFTOPS[m.rescue - 1];
}

export function advanceRescue(s) {
  const m = s.mission;
  m.rescue += 1;
  m.phase = 'sweep';
  m.sweepFound = false;
  s.flight.winch = 0;
  s.flight.cableState = 'STOWED';
}

function land(s, pad) {
  const f = s.flight;
  f.onGround = true;
  f.onPad = pad;
  f.y = pad.height + GEAR_HEIGHT;
  f.touchSink = Math.abs(f.vy);
  f.touchSpeed = f.speed;
  f.touchOff = Math.hypot(f.x - pad.x, f.z - pad.z);
  f.touchFlare = Math.round((f.pitch * 180) / Math.PI);
  f.touchDist = Math.round(f.touchOff);
  f.vy = 0;
}

function crash(s, why) {
  const f = s.flight;
  f.crashed = true;
  f.onGround = true;
  f.speed = 0;
  recordIncident(s, `CRASH — ${why}`);
}

export function recordIncident(s, text) {
  s.recorder.incidents.push(text);
  if (s.recorder.incidents.length > 6) s.recorder.incidents.shift();
}
