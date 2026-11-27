// screens.js — the title, proof, pause, end and pilot-log screens.
// One job: fill each screen from the state and show/hide it.
//
// The title is a rescue briefing board (stencil/mono, checklist layout,
// never a generic card grid). The proof is the debrief: headline, recorder
// chart, hover plan, 6 honest cells, the 5 rescue cells, medal + rank +
// BEST, incident log, pilot-log line.
import { RESCUES, REFITS } from './missions.js';
import { rescuedText, starsText, flightClock, floodM } from './state.js';
import { drawRecorder, touchdownPlanHTML, incidentLogText } from './recorder.js';
import { rankLetter, medalFor } from './saves.js';
import { renderRefits } from './hud.js';

const $ = (id) => document.getElementById(id);

export function renderTitle(s, saves) {
  $('mission-table').innerHTML = RESCUES.map((r) => {
    const flown = s.save.rescuesFlown >= r.n;
    const current = s.mission.rescue === r.n && !flown;
    const score = flown && s.mission.rescueScores && s.mission.rescueScores[r.n] ? s.mission.rescueScores[r.n] : 0;
    return `<div class="mrow ${current ? 'sel' : ''}" data-leg="${r.n}">
      <div class="mnum">${String(r.n).padStart(2, '0')}</div>
      <div class="mname">${r.name}<div class="msub">${r.goal}</div></div>
      <div class="mmeta">${r.from} → ${r.to}<br>${r.meta}</div>
      <div class="mscore">${flown ? `${score.toLocaleString('en-US')} PTS · ★★★` : current ? 'NEXT UP' : 'LOCKED'}</div>
    </div>`;
  }).join('');
  $('slots').innerHTML = saves.slots.map((slot, i) => `
    <div class="slot ${i === s.ui.selectedSlot ? 'sel' : ''}" data-slot="${i}">
      <div class="sname">PILOT ${i + 1}</div>
      <div class="scall">${slot.callsign}</div>
      <div class="sstat">SCORE ${slot.score.toLocaleString('en-US')}<br>RESCUES ${slot.legs} · ${slot.delivered} SAFE</div>
    </div>`).join('');
  $('count-banner').innerHTML =
    `<span><b>5</b> RESCUES</span>·<span><b>5</b> PATIENTS</span>·<span><b>15</b> STARS</span>`;
  renderRefits(s);
  $('btn-fly').textContent = `FLY — RESCUE ${s.mission.rescue} · ${RESCUES[s.mission.rescue - 1].name}`;
}

export function renderProof(s) {
  const m = s.mission;
  const last = m.lastRescue;
  $('proof-headline').textContent = last
    ? `${last.name} — PATIENT SAFE · ${last.stars} STARS · HOVER ${last.off.toFixed(1)} M OFF`
    : 'RESCUE 1 IN PROGRESS — FLY IT TO EARN THE DEBRIEF';
  $('proof-medal').textContent =
    `${medalFor(s)} · RANK ${rankLetter(s)} · BEST SCORE ${s.save.best.toLocaleString('en-US')} · SCORE ${s.save.score.toLocaleString('en-US')}`;
  const cells = [
    ['TOTAL SCORE', s.save.score.toLocaleString('en-US'), 'THIS SESSION · BEST ' + s.save.best.toLocaleString('en-US')],
    ['HOVER OFFSET', `${(last ? last.off : s.flight.hoverOff).toFixed(1)} M`, last && last.cleanHover ? 'CLEAN ✓ UNDER 6 M' : 'TARGET UNDER 6 M'],
    ['WINCH CABLE', `${last ? last.winchM.toFixed(1) : s.flight.winch.toFixed(1)} M`, 'CABLE PAID OUT TO THE PAD'],
    ['PATIENTS SAFE', `${m.rescued} / 5`, last ? `${last.name} DELIVERED` : 'FLY THE RESCUE'],
    ['FUEL LEFT', `${last ? last.fuelLeft : Math.floor(s.flight.fuel)}%`, 'BURNED ON THE RESCUE'],
    ['FLOOD LEVEL', `+${last ? last.floodM.toFixed(1) : floodM(s).toFixed(1)} M`, 'FERRY TERMINAL DROWNS AT 22 M'],
  ];
  $('proof-grid').innerHTML = cells.map(([lab, val, sub]) =>
    `<div class="pcell"><div class="lab">${lab}</div><div class="val">${val}</div><div class="sub">${sub}</div></div>`).join('');
  drawRecorder(s, $('recorder-chart'));
  $('touchdown-plan').innerHTML = touchdownPlanHTML(s);
  $('proof-sorties').innerHTML = RESCUES.map((r) => {
    const flown = s.save.rescuesFlown >= r.n;
    const sc = flown && m.rescueScores && m.rescueScores[r.n] ? m.rescueScores[r.n] : 0;
    return `<div class="scell"><div class="lab">RESCUE ${r.n} · ${r.name}</div>
      <div class="val">${flown ? sc.toLocaleString('en-US') + ' PTS' : '—'}</div>
      <div class="sub">${flown ? '★'.repeat(3) + ' · ' + r.patient : r.goal}</div></div>`;
  }).join('');
  $('proof-incident').textContent = incidentLogText(s);
  $('proof-note').textContent =
    `PILOT LOG — ${rescuedText(s)} · ${starsText(s)} · RESCUES ${s.save.rescuesFlown}/5 · FLIGHT TIME ${flightClock(s)} · ` +
    `REFITS: ${REFITS.filter((r) => m.refits[r.key]).map((r) => r.name).join(', ') || 'NONE YET'}`;
}

export function renderLog(s) {
  const m = s.mission;
  const r = RESCUES[m.rescue - 1];
  $('log-list').innerHTML = [
    `<b>CALLSIGN</b> ${s.save.callsign} · ST MARY'S HOSPITAL · ROOFTOP H · WATER +${floodM(s).toFixed(1)} M · SEARCHLIGHT ON`,
    `<b>SCORE</b> ${s.save.score.toLocaleString('en-US')} · BEST ${s.save.best.toLocaleString('en-US')} · RANK ${rankLetter(s)}`,
    `<b>CAMPAIGN</b> ${rescuedText(s)} · ${starsText(s)} · RESCUES ${s.save.rescuesFlown}/5`,
    `<b>RESCUE ${m.rescue}</b> ${r ? r.name : 'DONE'} — ${r ? r.goal : 'ALL PATIENTS SAFE'}`,
    `<b>FLOOD</b> WATER RISES IN ${Math.ceil(m.floodLeft / 60)} MIN — LOWEST ROOF DROWNS FIRST`,
    `<b>REFITS</b> ${REFITS.filter((x) => m.refits[x.key]).map((x) => x.name).join(', ') || 'NONE YET'} · POINTS ${m.refitPoints}`,
    `<b>INCIDENTS</b> ${s.recorder.incidents.length ? s.recorder.incidents[s.recorder.incidents.length - 1] : 'NONE — CLEAN SESSION'}`,
  ].join('<br>');
}

export function showScreen(s, name) {
  s.ui.screen = name;
  for (const id of ['title-screen', 'proof-screen', 'pause-screen', 'end-screen', 'log-screen']) {
    $(id).classList.remove('on');
  }
  const map = { title: 'title-screen', proof: 'proof-screen', pause: 'pause-screen', end: 'end-screen', log: 'log-screen', fly: null };
  if (map[name]) $(map[name]).classList.add('on');
  $('hud').classList.toggle('on', name === 'fly' || name === 'pause' || name === 'proof');
  $('panel').classList.toggle('on', name === 'fly' || name === 'pause');
  $('canopy').classList.toggle('on', name === 'fly' && s.ui.camera === 'cockpit');
  // The top bar lives on title/proof only: on fly/pause the HUD's own boxes
  // ARE the top bar, and the persistent bar collides with their labels.
  // The bottom bar is on all four (it reads over the panel's dark base).
  $('pbar-top').style.display = (name === 'proof' || name === 'title') ? 'flex' : 'none';
  $('pbar-bottom').style.display = (name === 'fly' || name === 'pause' || name === 'proof' || name === 'title') ? 'flex' : 'none';
  document.getElementById('status').textContent =
    name === 'fly' ? 'NIGHT MEDEVAC — flying' : `NIGHT MEDEVAC — ${name} screen`;
}
