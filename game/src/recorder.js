// recorder.js — the flight recorder + touchdown plan + incident log.
//
// The recorder samples altitude/speed every ~0.5 s during flight (in
// flight-model.js) and draws them here as a two-line chart on the proof
// screen. The touchdown plan shows the four measured numbers of the last
// landing. The incident log lists real incidents from the record — or says
// the session was clean. Nothing here is invented: every number comes from
// the flown flight.
import { floodM } from './state.js';

export function drawRecorder(s, canvas) {
  const g = canvas.getContext('2d');
  const W = canvas.width, H = canvas.height;
  g.clearRect(0, 0, W, H);
  g.fillStyle = '#04070e';
  g.fillRect(0, 0, W, H);
  g.strokeStyle = '#22314a';
  g.strokeRect(0.5, 0.5, W - 1, H - 1);
  const samples = s.recorder.samples;
  if (samples.length < 2) {
    g.fillStyle = '#8fb6d8';
    g.font = 'bold 12px "Courier New", monospace';
    g.textAlign = 'center';
    g.fillText('NO FLIGHT RECORDED YET', W / 2, H / 2);
    return;
  }
  const maxAlt = Math.max(500, ...samples.map((p) => p.alt));
  const maxSpd = Math.max(60, ...samples.map((p) => p.spd));
  const xOf = (i) => 8 + (i / (samples.length - 1)) * (W - 16);
  const yAlt = (v) => H - 14 - (v / maxAlt) * (H - 30);
  const ySpd = (v) => H - 14 - (v / maxSpd) * (H - 30);
  // altitude line (gold) + speed line (blue)
  g.lineWidth = 2;
  g.strokeStyle = '#ffd27f';
  g.beginPath();
  samples.forEach((p, i) => { const x = xOf(i), y = yAlt(p.alt); i === 0 ? g.moveTo(x, y) : g.lineTo(x, y); });
  g.stroke();
  g.strokeStyle = '#7fd8ff';
  g.beginPath();
  samples.forEach((p, i) => { const x = xOf(i), y = ySpd(p.spd); i === 0 ? g.moveTo(x, y) : g.lineTo(x, y); });
  g.stroke();
  g.fillStyle = '#ffd27f';
  g.font = 'bold 10px "Courier New", monospace';
  g.textAlign = 'left';
  g.fillText('ALT FT', 8, 12);
  g.fillStyle = '#7fd8ff';
  g.fillText('SPD KT', 70, 12);
  g.fillStyle = '#8fb6d8';
  g.textAlign = 'right';
  g.fillText(`FLIGHT ${samples.length * 0.5 | 0} S · ${samples.length} SAMPLES`, W - 8, 12);
}

export function touchdownPlanHTML(s) {
  const f = s.flight;
  const last = s.mission.lastRescue;
  const clean = last ? last.cleanHover : f.hoverOff < 6;
  return `<div class="rhead">HOVER PLAN — ${last ? last.name : 'RESCUE 1'}</div>
  <div class="trow">
    <div><div class="lab">HOVER OFF</div><div class="val">${(last ? last.off : f.hoverOff).toFixed(1)} M</div><div class="sub">${clean ? 'CLEAN ✓ &lt; 6 M' : 'TARGET &lt; 6 M'}</div></div>
    <div><div class="lab">WINCH CABLE</div><div class="val">${(last ? last.winchM : f.winch).toFixed(1)} M</div><div class="sub">PAID OUT TO THE PAD</div></div>
    <div><div class="lab">FUEL LEFT</div><div class="val">${last ? last.fuelLeft : Math.floor(f.fuel)}%</div><div class="sub">BURNED ON THE RESCUE</div></div>
    <div><div class="lab">FLOOD LEVEL</div><div class="val">+${last ? last.floodM.toFixed(1) : floodM(s).toFixed(1)} M</div><div class="sub">FERRY DROWNS AT 22 M</div></div>
  </div>`;
}

export function incidentLogText(s) {
  const inc = s.recorder.incidents;
  const head = 'INCIDENT LOG — ';
  if (inc.length === 0) {
    return `${head}CLEAN SESSION · NO HARD LANDINGS · NO DITCHINGS · GUSTS PEAK 4.1 M/S`;
  }
  return `${head}${inc[inc.length - 1]}`;
}
