// hud.js — the HUD: every DOM box on the flight screens, updated from the
// state and nothing else. One job: render the state legibly.
//
// The persistent HUD is the same on all four shots: a slim top bar
// (callsign + heading + score) and a slim bottom bar (the same numbers again
// in one line), the 6 top boxes (altitude, speed, heading, rotor, score,
// flood timer), the resource bars (fuel / airframe / winch / flood), the radio
// log, the rescue checklist, the hover check, the chart, the compass, the
// coaching banner and the one big moment line. No controls manual on the
// cover — the controls legend lives on the title screen only.
import {
  altFt, speedKt, headingDeg, fuelPct, rotorPct, winchM, floodM,
  floodText, rescuedText, starsText, flightClock,
} from './state.js';
import { rescueOf, rescueStatusText, REFITS } from './missions.js';
import { currentTarget } from './flight-model.js';
import { renderRadio } from './radio.js';
import { drawCompass } from './instruments.js';
import { drawChart } from './chart.js';

const $ = (id) => document.getElementById(id);

export function updateHud(s, radio) {
  const f = s.flight, m = s.mission;
  const rescue = rescueOf(s);
  const inFlight = s.ui.screen === 'fly';
  const target = currentTarget(s);

  // top boxes — the same getters the gauges and the bottom bar use
  $('hud-alt-v').textContent = altFt(s);
  $('hud-spd-v').textContent = speedKt(s);
  $('hud-hdg-v').textContent = String(headingDeg(s)).padStart(3, '0');
  $('hud-rpm-v').textContent = `${rotorPct(s)}%`;
  $('hud-score-v').textContent = s.save.score.toLocaleString('en-US');
  $('hud-score-sub').textContent = `${rescuedText(s)} · ${starsText(s)}`;
  $('hud-storm-v').textContent = floodText(s);
  $('hud-storm-sub').textContent = `FLOOD +${floodM(s).toFixed(1)} M — ROOFTOPS DROWNING`;

  // resource bars
  $('hud-fuel-v').textContent = `${fuelPct(s)}%`;
  $('hud-fuel-bar').style.width = `${fuelPct(s)}%`;
  $('hud-airframe-v').textContent = `${Math.floor(f.airframe)}%`;
  $('hud-airframe-bar').style.width = `${f.airframe}%`;
  $('hud-cargo-v').textContent = `${winchM(s)} M / 30 M · ${f.cableState}`;
  $('hud-cargo-bar').style.width = `${Math.min(100, (f.winch / 30) * 100)}%`;
  $('hud-icing-v').textContent = `+${floodM(s).toFixed(1)} M`;
  $('hud-icing-bar').style.width = `${Math.min(100, (floodM(s) / 26) * 100)}%`;
  $('hud-rescue-v').textContent =
    m.phase === 'sweep' ? 'SWEEPING' : m.phase === 'hover' ? 'HOVERING' :
    m.phase === 'winch' ? 'WINCH DOWN' : m.phase === 'carry' ? 'PATIENT ABOARD' :
    m.phase === 'deliver' ? 'DELIVERING' : 'RESCUE DONE';

  // objective
  $('hud-obj-kicker').textContent = rescue ? `RESCUE ${rescue.n} OF 5 · FLOOD RISING` : 'CAMPAIGN DONE';
  $('hud-obj-name').textContent = rescue ? rescue.name : 'ALL PATIENTS SAFE';
  $('hud-obj-sub').textContent = rescueObjectiveText(s);

  // radio + checklist + hover check + chart + compass
  renderRadio(radio, $('radio-log'));
  renderChecklist(s);
  renderHoverCheck(s);
  drawChart(s, $('chart-c'));
  drawCompass(s, $('hud-compass-c'));

  // messages, moment line, decision, coaching
  $('hud-msg').textContent = s.ui.msg || '';
  const moment = $('hud-moment');
  if (s.ui.moment && inFlight) {
    moment.style.display = 'block';
    moment.textContent = s.ui.moment;
  } else {
    moment.style.display = 'none';
  }
  const dec = $('hud-decision');
  if (s.ui.decision === 'fuel') {
    dec.style.display = 'block';
    dec.textContent = `FUEL LOW ${fuelPct(s)}% — 1 DIVERT TO ST MARY'S · 2 PRESS ON`;
  } else if (s.ui.decision === 'flood') {
    dec.style.display = 'block';
    dec.textContent = `FLOOD ${floodText(s)} LEFT — 1 CLIMB CLEAR · 2 WINCH NOW`;
  } else {
    dec.style.display = 'none';
  }
  $('hud-coach').textContent = coachText(s);
  $('hud-warn').textContent = s.ui.warn || '';

  // wind + throttle line
  $('hud-wind').textContent =
    `WIND 310°/18 KT GUST ${f.gust >= 0 ? '+' : ''}${f.gust.toFixed(1)} · COLL ${Math.round(f.throttle * 100)}% · ROTOR ${rotorPct(s)}%`;
  $('hud-hint').textContent =
    'W/S COLLECTIVE · ARROWS FLY · A/D YAW · SPACE WINCH / DELIVER · C CAMERA';

  // persistent slim bars — the same numbers, one line each
  $('pbar-top-c').textContent = `HDG ${String(headingDeg(s)).padStart(3, '0')}° · ${rescueStatusText(s)}`;
  $('pbar-top-r').textContent = `SCORE ${s.save.score.toLocaleString('en-US')} · BEST ${s.save.best.toLocaleString('en-US')}`;
  $('pbar-bot').textContent =
    `ALT ${altFt(s)} FT · SPD ${speedKt(s)} KT · HDG ${String(headingDeg(s)).padStart(3, '0')}° · ` +
    `FUEL ${fuelPct(s)}% · WINCH ${winchM(s)} M · FLOOD +${floodM(s).toFixed(1)} M · ` +
    `SCORE ${s.save.score.toLocaleString('en-US')} · ${rescuedText(s)} · ${starsText(s)} · ${flightClock(s)}`;
}

function rescueObjectiveText(s) {
  const m = s.mission, f = s.flight;
  const target = currentTarget(s);
  if (!target) return 'ALL FIVE PATIENTS SAFE — CAMPAIGN COMPLETE';
  const d = Math.round(Math.hypot(f.x - target.x, f.z - target.z));
  if (m.phase === 'sweep') return `SWEEP THE CONE — ${target.name} ${target.roof} · ${d} M OUT`;
  if (m.phase === 'hover') return `HOVER OVER ${target.roof} — ${d} M OFF · ${Math.round(f.y - target.height)} M UP`;
  if (m.phase === 'winch') return `WINCH DOWN — CABLE ${winchM(s)} M · HOLD THE HOVER`;
  if (m.phase === 'carry') return `PATIENT ABOARD — FLY TO ST MARY'S HELIPAD · ${d} M`;
  if (m.phase === 'deliver') return `OVER ST MARY'S HELIPAD — PRESS SPACE TO DELIVER`;
  return 'RESCUE COMPLETE — NEXT ROOFTOP';
}

function renderChecklist(s) {
  const m = s.mission;
  const rescue = rescueOf(s);
  const steps = ['SWEEP THE CONE', 'HOVER OVER THE PAD', 'LOWER THE WINCH', 'PATIENT ABOARD', 'FLY TO ST MARY\u2019S', 'DELIVER'];
  const order = ['sweep', 'hover', 'winch', 'carry', 'deliver', 'done'];
  const cur = order.indexOf(m.phase);
  const doneIdx = m.phase === 'done' ? steps.length : cur;
  const rows = steps.map((t, i) => {
    const cls = i < doneIdx ? 'done' : i === doneIdx ? 'cur' : '';
    const mark = i < doneIdx ? '✓' : i === doneIdx ? '▸' : '○';
    return `<div class="cline ${cls}">${mark} ${t}</div>`;
  }).join('');
  const next = rescue && rescue.n < 5
    ? `NEXT: ${['', 'RIVERSIDE TOWER', 'MARKET HALL', 'SCHOOL GYM', 'GRAND HOTEL', 'FERRY TERMINAL'][rescue.n + 1]}`
    : 'NEXT: CAMPAIGN DONE';
  $('checklist').innerHTML =
    `<div class="rhead">RESCUE — ${rescue ? rescue.name : 'DONE'}</div>${rows}` +
    `<div class="cline sub">${rescue ? rescue.patient : 'ALL PATIENTS SAFE'}</div>` +
    `<div class="cline sub">${next}</div>`;
}

function renderHoverCheck(s) {
  const f = s.flight;
  const m = s.mission;
  const mark = (ok) => (ok ? '✓' : '·');
  // Carrying a patient home, the live offset is to the hospital, 100+ m
  // away — it reads as a failed hover. Show the hover that earned the
  // patient instead: the last hover is the honest number here.
  if ((m.phase === 'carry' || m.phase === 'deliver') && m.lastHover) {
    const h = m.lastHover;
    $('landing-check').innerHTML =
      `<div class="rhead">HOVER CHECK — LAST ${h.roof}</div>` +
      `<div class="lrow">PAD OFFSET <b>${h.off.toFixed(1)} M</b> <span>${mark(h.off <= 12)} &lt; 12 M</span></div>` +
      `<div class="lrow">HEIGHT <b>${h.height.toFixed(1)} M</b> <span>${mark(h.height >= 4 && h.height <= 16)} 4–16 M</span></div>` +
      `<div class="lrow">SPEED <b>${Math.round(h.speed * 1.94)} KT</b> <span>${mark(h.speed * 1.94 <= 6)} &lt; 6 KT</span></div>` +
      `<div class="lrow">CONE <b>${h.cone ? 'ON TARGET ✓' : 'SWEEPING'}</b> <span>CABLE ${(m.winchM || 0).toFixed(1)} M</span></div>`;
    return;
  }
  const target = currentTarget(s);
  const d = target ? Math.hypot(f.x - target.x, f.z - target.z) : 99;
  const above = target ? f.y - target.height : 0;
  const offOk = d <= 12;
  const hgtOk = above >= 4 && above <= 16;
  const spdOk = speedKt(s) <= 6;
  $('landing-check').innerHTML =
    `<div class="rhead">HOVER CHECK — ${target ? target.roof : '—'}</div>` +
    `<div class="lrow">PAD OFFSET <b>${d.toFixed(1)} M</b> <span>${mark(offOk)} &lt; 12 M</span></div>` +
    `<div class="lrow">HEIGHT <b>${above.toFixed(1)} M</b> <span>${mark(hgtOk)} 4–16 M</span></div>` +
    `<div class="lrow">SPEED <b>${speedKt(s)} KT</b> <span>${mark(spdOk)} &lt; 6 KT</span></div>` +
    `<div class="lrow">CONE <b>${f.searchOnTarget ? 'ON TARGET ✓' : 'SWEEPING'}</b> <span>CABLE ${winchM(s)} M</span></div>`;
}

function coachText(s) {
  const f = s.flight, m = s.mission;
  const target = currentTarget(s);
  if (f.crashed) return 'MARA · MEDEVAC 7 DOWN — SEND THE BOAT TEAM';
  if (m.floodFailed) return 'MARA · THE WATER HAS THE LOWEST ROOF — GET HER UP';
  if (s.ui.decision === 'flood') return 'MARA · WATER RISING — CLIMB OR WINCH NOW, MEDEVAC 7';
  if (s.ui.decision === 'fuel') return 'MARA · FUEL LOW — DIVERT OR PRESS ON, YOUR CALL';
  if (m.phase === 'hover' && target) {
    const d = Math.hypot(f.x - target.x, f.z - target.z);
    if (d > 12) return `MARA · ${d.toFixed(0)} M OFF THE PAD — EASE BACK OVER THE H`;
    if (f.speed > 3) return 'MARA · TOO FAST TO WINCH — HOLD HER STEADY';
    return 'MARA · STEADY OVER THE H — SPACE TO LOWER THE WINCH';
  }
  if (m.phase === 'winch') return 'MARA · CABLE GOING DOWN — HOLD THE HOVER, DON\u2019T DRIFT';
  if (m.phase === 'carry') return 'MARA · PATIENT ABOARD — ST MARY\u2019S PAD, STEADY NOW';
  if (m.phase === 'deliver') return 'MARA · OVER THE H — SPACE TO DELIVER';
  if (m.phase === 'sweep') return 'MARA · WATER RISING — KEEP THE CONE ON THE ROOFTOP';
  return 'MARA · WATER RISING — KEEP THE CONE ON THE ROOFTOP';
}

export function renderRefits(s) {
  const m = s.mission;
  $('refit-row').innerHTML =
    `<div class="rhead">TURNAROUND — PICK 1 OF 3 · REFIT POINTS: ${m.refitPoints}</div>` +
    REFITS.map((r) => {
      const owned = m.refits[r.key];
      const dis = owned || m.refitPoints < 1 ? 'disabled' : '';
      return `<button class="refit-btn" data-refit="${r.key}" ${dis}>${owned ? '✓ ' : ''}${r.name} — ${r.desc}</button>`;
    }).join('') +
    `<div class="rnote">Each refit costs 1 point, earned per rescue flown. ${m.refitPoints === 0 ? 'Fly a rescue to earn one.' : ''}</div>`;
}
