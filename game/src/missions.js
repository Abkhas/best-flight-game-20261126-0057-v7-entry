// missions.js — the 5-rescue campaign, the searchlight sweep, the winch,
// the scoring rules and the decisions. One job: turn flown events into
// score, progress and debrief.
//
// Scoring (single source of truth — every point is added here, and only here):
//   FIND (searchlight on the rooftop) +1000 · PATIENT ABOARD +4000
//   DELIVER TO ST MARY'S +5000 · CLEAN HOVER BONUS +1000.
//   A clean rescue totals 11,000; five rescues total 55,000. Hoist refit
//   adds +500 on every deliver. Stars: 1 per rescue flown + 1 clean hover
//   + 1 delivered with the flood clock above 60 s — 3 per rescue, 15 total.
//
// Rescues (a campaign, not one loop — each rooftop is a different patient
// with a different roof height and a different flood deadline):
//   1 RIVERSIDE TOWER B — elderly man, 72 · roof 38 m
//   2 MARKET HALL C — mother + child · roof 30 m
//   3 SCHOOL GYM D — teacher, asthma · roof 26 m
//   4 GRAND HOTEL E — night porter · roof 48 m
//   5 FERRY TERMINAL F — ferry crew of 3 · roof 22 m, drowns first
// The flood rises 2.4 m + 0.08 m/s; 05:00 on the clock. Any rooftop the
// water reaches before its patient is aboard is lost.
import { HOSPITAL, ROOFTOPS, currentTarget } from './flight-model.js';
import { recordIncident } from './flight-model.js';
import { floodM } from './state.js';

export const RESCUES = ROOFTOPS.map((r, i) => ({
  n: i + 1, name: r.name, roof: r.roof, patient: r.patient,
  from: "ST MARY'S HOSPITAL", to: r.name,
  goal: `Winch ${r.patient.split(' · ')[0]} off ${r.roof}`,
  meta: `${r.roof} · ROOF ${r.height} M · CLEARANCE ${(r.height - 2.4).toFixed(1)} M`,
  dir: 1, pad: r,
}));
// the meta line is built once the state exists; fix it in startRescue
export const SCORE = {
  FIND: 1000, ABOARD: 4000, DELIVER: 5000, HOVER_BONUS: 1000, HOIST_BONUS: 500,
};

export function rescueOf(s) { return RESCUES[s.mission.rescue - 1]; }
export function destPad(s) { return currentTarget(s); }

export function addScore(s, n, why) {
  s.save.score += n;
  s.mission.rescueScore += n;
  if (s.save.score > s.save.best) s.save.best = s.save.score;
  return why;
}

export function startRescue(s, n) {
  const m = s.mission, f = s.flight;
  m.rescue = n;
  m.phase = 'sweep';
  m.sweepFound = false;
  m.fuelDecision = null;
  m.floodDecision = null;
  m.rescueScore = 0;
  f.x = HOSPITAL.x; f.z = HOSPITAL.z; f.y = HOSPITAL.height + 0.6;
  f.heading = 0; // north, into the city
  f.speed = 0; f.throttle = 0; f.pitch = 0; f.bank = 0; f.vy = 0;
  f.onGround = true; f.crashed = false; f.onPad = HOSPITAL; f.winch = 0;
  f.cableState = 'STOWED'; f.rotor = 0; f.hoverOff = 99; f.hoverTime = 0;
  s.ui.moment = '';
  s.ui.decision = null;
}

// The phase machine, called every frame from main.js. Real events only:
// the phase changes when the flight state actually satisfies it.
export function updateMission(s) {
  const m = s.mission, f = s.flight;
  // real frame time (headless runs slow motion — never assume 1/60)
  const dt = Math.min(0.1, Math.max(0, s.flight.time - (s._updT || s.flight.time)));
  s._updT = s.flight.time;
  const target = currentTarget(s);
  if (!target) return;
  const d = Math.hypot(f.x - target.x, f.z - target.z);
  const abovePad = f.y - target.height; // metres above the rooftop

  // --- sweep: the searchlight finds the patient ---
  if (m.phase === 'sweep' && !f.onGround) {
    if (f.searchOnTarget && d < 90) {
      m.sweepFound = true;
      addScore(s, SCORE.FIND, 'FOUND');
      m.phase = 'hover';
      s.ui.msg = `PATIENT FOUND ✓ IN THE CONE +1000`;
      s.ui.moment = `PATIENT FOUND ✓ ${target.name}`;
      recordIncident(s, `SEARCHLIGHT FOUND THE PATIENT — ${target.name} ${target.roof}`);
    } else {
      s.ui.msg = `SWEEP THE CONE — ${target.name} ${target.roof} · ${Math.round(d)} M`;
    }
  }

  // --- hover: hold steady over the pad ---
  if (m.phase === 'hover' && !f.onGround) {
    f.hoverOff = d;
    const steady = d < 12 && abovePad >= 4 && abovePad <= 16 && f.speed < 3;
    if (steady) {
      f.hoverTime += dt;
      s.ui.msg = `HOVER STEADY ✓ ${f.hoverTime.toFixed(1)} S — PRESS SPACE TO LOWER THE WINCH`;
    } else {
      f.hoverTime = Math.max(0, f.hoverTime - dt * 2);
      s.ui.msg = `HOVER OVER THE PAD — ${Math.round(d)} M OFF · ${Math.round(abovePad)} M UP · SPD ${Math.round(f.speed * 1.94)} KT`;
    }
  }

  // --- winch: the cable pays out on its own; the patient comes up ---
  if (m.phase === 'winch') {
    const need = Math.max(0, f.y - target.height - 1);
    f.cableState = 'LOWERING';
    f.winch = Math.min(need, f.winch + 6 * dt);
    if (f.winch >= need - 0.5) {
      f.cableState = 'ON THE PAD';
      const cleanHover = f.hoverOff < 6;
      m.lastHover = { off: f.hoverOff, height: f.y - target.height, speed: f.speed, roof: target.roof, cone: f.searchOnTarget };
      m.winchM = f.winch;
      addScore(s, SCORE.ABOARD, 'ABOARD');
      if (cleanHover) addScore(s, SCORE.HOVER_BONUS, 'CLEAN HOVER');
      m.phase = 'carry';
      f.cableState = 'RAISING';
      s.ui.msg = `PATIENT ABOARD ✓ +4000${cleanHover ? ' +1000 CLEAN HOVER' : ''}`;
      s.ui.moment = 'PATIENT ABOARD ✓';
      recordIncident(s, `PATIENT ABOARD — ${target.name} ${target.roof}, CABLE ${f.winch.toFixed(1)} M`);
    }
  }

  // --- carry: the cable reels in while you fly to the hospital ---
  // NOTE: measure against the HOSPITAL here, not `target`/`d`/`abovePad` —
  // those were captured at the top of this call, when the phase was still
  // 'winch' and the target was the rescue rooftop.
  if (m.phase === 'carry') {
    f.winch = Math.max(0, f.winch - 8 * dt);
    if (f.winch <= 0) f.cableState = 'STOWED';
    const dh = Math.hypot(f.x - HOSPITAL.x, f.z - HOSPITAL.z);
    const ah = f.y - HOSPITAL.height;
    if (!f.onGround && dh < 14 && ah >= 4 && ah <= 16 && f.speed < 3) {
      m.phase = 'deliver';
      s.ui.msg = `OVER ST MARY'S HELIPAD — PRESS SPACE TO DELIVER`;
    }
  }

  // --- deliver prompt + decisions ---
  if (m.phase === 'deliver' && !f.onGround) {
    s.ui.msg = `OVER ST MARY'S HELIPAD — PRESS SPACE TO DELIVER THE PATIENT`;
  }
  if (!f.onGround && !m.fuelDecision && f.fuel < 45) {
    s.ui.decision = 'fuel';
  } else if (!f.onGround && !m.floodDecision && m.floodLeft < 120) {
    s.ui.decision = 'flood';
  } else if (f.onGround) {
    s.ui.decision = null;
  }
}

export function rescueStatusText(s) {
  const m = s.mission;
  const r = rescueOf(s);
  const phaseNames = {
    sweep: 'SWEEP THE CONE', hover: 'HOVER OVER THE PAD', winch: 'WINCH DOWN',
    carry: 'FLY TO ST MARY\u2019S', deliver: 'DELIVER THE PATIENT', done: 'RESCUE DONE',
  };
  return `RESCUE ${r ? r.n : 5} OF 5 · ${r ? r.name : 'CAMPAIGN DONE'} — ${phaseNames[m.phase] || ''}`;
}

// SPACE: lower the winch over the rescue rooftop; deliver at the hospital.
export function pressSpace(s) {
  const m = s.mission, f = s.flight;
  const target = currentTarget(s);
  if (!target) return null;
  if (m.phase === 'hover' && !f.onGround) {
    const d = Math.hypot(f.x - target.x, f.z - target.z);
    const abovePad = f.y - target.height;
    if (d < 12 && abovePad >= 4 && abovePad <= 16 && f.speed < 3) {
      m.phase = 'winch';
      f.winch = 0;
      s.ui.msg = 'WINCH DOWN — HOLD THE HOVER';
      return 'winch';
    }
    s.ui.msg = 'NOT STEADY — CENTRE THE PAD, SLOW DOWN';
    return null;
  }
  if (m.phase === 'deliver' && !f.onGround) {
    const d = Math.hypot(f.x - HOSPITAL.x, f.z - HOSPITAL.z);
    if (d < 14) {
      let bonus = 0;
      if (m.refits.hoist) bonus = SCORE.HOIST_BONUS;
      addScore(s, SCORE.DELIVER + bonus, 'DELIVERED');
      m.rescued += 1;
      s.save.deliveries += 1;
      s.save.rescuesFlown += 1;
      if (m.refitPoints < 3) m.refitPoints += 1;
      const cleanHover = f.hoverOff < 6;
      const onTime = m.floodLeft > 60;
      m.rescueScores = m.rescueScores || {};
      m.rescueScores[m.rescue] = m.rescueScore;
      const stars = 1 + (cleanHover ? 1 : 0) + (onTime ? 1 : 0);
      m.stars += stars;
      s.save.stars += stars;
      m.lastRescue = {
        name: rescueOf(s).name, score: m.rescueScore,
        sink: f.touchSink, speed: f.touchSpeed, off: f.hoverOff,
        winchM: m.winchM || f.winch, fuelLeft: Math.floor(f.fuel),
        floodM: Math.round(floodM(s) * 10) / 10,
        stars, rescued: m.rescued, cleanHover, onTime,
      };
      s.ui.msg = `DELIVERED ✓ PATIENT SAFE +5000${bonus ? ' +500 HOIST' : ''}`;
      s.ui.moment = 'PATIENT SAFE ✓ DELIVERED';
      recordIncident(s, `DELIVERED — ${rescueOf(s).name} PATIENT SAFE AT ST MARY'S, ${m.rescued}/5 RESCUED`);
      if (m.rescue >= 5) {
        m.phase = 'done';
      } else {
        m.rescue += 1;
        m.rescueScore = 0;
        m.phase = 'sweep';
        m.sweepFound = false;
        f.winch = 0; f.cableState = 'STOWED';
      }
      return 'delivered';
    }
    s.ui.msg = 'NOT OVER THE HELIPAD — CENTRE THE H';
    return null;
  }
  return null;
}

// Decisions, answered on the real input path (keys 1 / 2).
export function answerDecision(s, key) {
  const m = s.mission, f = s.flight;
  if (s.ui.decision === 'fuel') {
    if (key === '1') {
      m.fuelDecision = 'DIVERT';
      s.save.floodDecision = 'DIVERT';
      s.ui.msg = 'DIVERTING TO ST MARY\u2019S — FUEL FIRST';
      s.ui.decision = null;
      recordIncident(s, 'FUEL DECISION — DIVERTED TO ST MARY\u2019S, RESCUE ABANDONED');
    } else if (key === '2') {
      m.fuelDecision = 'PRESS ON'; s.save.floodDecision = 'PRESS ON';
      s.ui.msg = 'PRESSING ON — WATCH THE FUEL';
      s.ui.decision = null;
    }
    return true;
  }
  if (s.ui.decision === 'flood') {
    if (key === '1') {
      m.floodDecision = 'CLIMB'; s.save.winchDecision = 'CLIMB';
      f.fuel = Math.max(0, f.fuel - 3);
      s.ui.msg = 'CLIMBING CLEAR OF THE ROOFTOPS — FUEL BURNS';
      s.ui.decision = null;
      recordIncident(s, 'FLOOD DECISION — CLIMBED CLEAR, FUEL BURNING');
    } else if (key === '2') {
      m.floodDecision = 'WINCH NOW'; s.save.winchDecision = 'WINCH NOW';
      s.ui.msg = 'WINCHING NOW — WATER RISING, NO WAITING';
      s.ui.decision = null;
    }
    return true;
  }
  return false;
}

// Turnaround pick-1-of-3: spend one refit point between rescues.
export function buyRefit(s, which) {
  const m = s.mission;
  if (m.refitPoints < 1 || m.refits[which]) return false;
  m.refitPoints -= 1;
  m.refits[which] = true;
  return true;
}
export const REFITS = [
  { key: 'light', name: 'WIDE SEARCHLIGHT', desc: 'Cone locks 50% farther out' },
  { key: 'tanks', name: 'EXTRA FUEL TANKS', desc: 'Fuel burns half as fast' },
  { key: 'hoist', name: 'HEAVY HOIST', desc: '+500 pts on every deliver' },
];
