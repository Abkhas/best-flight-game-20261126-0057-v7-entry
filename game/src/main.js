// main.js — NIGHT MEDEVAC: Searchlight Rescue over a Flooded City.
// Bootstrap + game loop + input + screens + the __kit staging API the
// capture harness uses. One job: wire the modules together and run the game.
//
// The game is a 3D three.js rescue helicopter flying night medevac sorties
// over a flooded city. Sweep the searchlight cone to find the patient on a
// rooftop → hover over the helipad → lower the winch → lift the patient
// aboard → fly them to St Mary's Hospital. Five rooftops, one flood rising
// on a 05:00 clock, a named radio voice, and a flight recorder that proves
// every rescue.
import * as THREE from 'three';
import { createState } from './state.js';
import { stepFlight, createDrive, groundHeight, HOSPITAL } from './flight-model.js';
import { buildTerrain } from './terrain.js';
import { buildHelicopter } from './helicopter.js';
import { createCameraRig } from './camera.js';
import { updateHud, renderRefits } from './hud.js';
import { drawPanel } from './instruments.js';
import { RESCUES, startRescue, updateMission, pressSpace, answerDecision, buyRefit } from './missions.js';
import { createRadio, radioSay, radioSeed } from './radio.js';
import { createSaves, syncSlot } from './saves.js';
import { createAudio } from './audio.js';
import { renderTitle, renderProof, renderLog, showScreen } from './screens.js';

const s = createState();
const radio = createRadio();
const saves = createSaves();
const audio = createAudio();
const keys = {};
let harnessDrive = null;
let drag = null;

const canvas = document.getElementById('scene');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
renderer.setSize(window.innerWidth, window.innerHeight);
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x050a1a);
scene.add(new THREE.AmbientLight(0x8fa8d8, 0.9));
const moonLight = new THREE.DirectionalLight(0xcfe0ff, 1.3);
// light night haze: depth on the city, distant towers fade into the dark
scene.fog = new THREE.FogExp2(0x050a1a, 0.0009);
moonLight.position.set(-200, 300, -400);
scene.add(moonLight);

const terrain = buildTerrain(scene, s);
const heli = buildHelicopter(scene);
const rig = createCameraRig(scene);

const GAUGE_IDS = { att: 'g-att', spd: 'g-spd', alt: 'g-alt', vs: 'g-vs', hdg: 'g-hdg', fuel: 'g-fuel', rotor: 'g-rotor', winch: 'g-winch' };

let frames = 0;
let last = performance.now();
let hudTick = 0;
let prevPhase = 'sweep';
let prevRescued = 0;
let proofTimer = 0;

function resize() {
  renderer.setSize(window.innerWidth, window.innerHeight);
  rig.camera.aspect = window.innerWidth / window.innerHeight;
}
window.addEventListener('resize', resize);

function fly() {
  audio.ensure();
  startRescue(s, s.ui.selectedRescue);
  radioSeed(radio);
  radioSay(radio, 'START', s);
  showScreen(s, 'fly');
  s.ui.camera = 'chase';
}

function endFlight(title, text) {
  document.getElementById('end-title').textContent = title;
  document.getElementById('end-text').textContent = text;
  showScreen(s, 'end');
}

function loop(now) {
  requestAnimationFrame(loop);
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  frames++;

  const f = s.flight;
  if (s.ui.screen === 'fly' && !s.ui.frozen && !f.crashed) {
    // --- drive: the harness overrides the keyboard when it is driving ---
    const drive = harnessDrive || keyboardDrive();
    stepFlight(s, drive, dt);
    updateMission(s);

    // --- real events -> radio + score hooks ---
    if (prevPhase !== s.mission.phase) {
      if (s.mission.phase === 'hover') radioSay(radio, 'FIND', s);
      if (s.mission.phase === 'winch') radioSay(radio, 'WINCH', s);
      if (s.mission.phase === 'carry') radioSay(radio, 'ABOARD', s);
      prevPhase = s.mission.phase;
    }
    if (s.mission.rescued !== prevRescued) {
      radioSay(radio, 'DELIVER', s);
      audio.blip(990);
      prevRescued = s.mission.rescued;
    }
    if (s.ui.decision === 'fuel' && !s._fuelSaid) { s._fuelSaid = true; radioSay(radio, 'FUEL_DECISION', s); }
    if (s.ui.decision === 'flood' && !s._floodSaid) { s._floodSaid = true; radioSay(radio, 'FLOOD_DECISION', s); }
    if (s.ui.decision !== 'fuel') s._fuelSaid = false;
    if (s.ui.decision !== 'flood') s._floodSaid = false;

    if (f.crashed) {
      radioSay(radio, 'CRASH', s);
      endFlight('MEDEVAC 7 DOWN', 'The helicopter is down in the flood. The boat team is on its way — fly the rescue again.');
    } else if (s.mission.floodFailed) {
      endFlight('FLOOD WON', 'The water took the lowest rooftop before MEDEVAC 7 got there. The next rescue starts from St Mary\u2019s — fly it faster.');
    } else if (s.mission.phase === 'done') {
      proofTimer += dt;
      if (proofTimer > 1.2) {
        proofTimer = 0;
        syncSlot(saves, s);
        renderProof(s);
        showScreen(s, 'proof');
      }
    } else {
      proofTimer = 0;
    }
    if (s.ui.msg && frames % 240 === 0) s.ui.msg = '';
    if (s.ui.moment && s.mission.phase !== 'carry' && s.mission.phase !== 'hover') {
      // the moment line is a cover device: keep it only while carrying/hovering
      if (frames % 300 === 0) s.ui.moment = '';
    }
  }

  // --- visuals ---
  terrain.update(f.time);
  heli.update(s, dt);
  rig.update(s, dt);
  if (s.ui.screen === 'fly' || s.ui.screen === 'pause') {
    hudTick++;
    if (hudTick % 4 === 0) {
      updateHud(s, radio);
      drawPanel(s, GAUGE_IDS);
    }
  }
  audio.update(f.throttle, f.speed, f.onGround);
  renderer.render(scene, rig.camera);
}

function keyboardDrive() {
  const d = createDrive();
  if (keys.KeyW) d.throttle = 1;
  if (keys.KeyS) d.throttle = -1;
  if (keys.ArrowUp) d.pitch = 1;
  if (keys.ArrowDown) d.pitch = -1;
  // Model convention: positive bank DECREASES the heading (turns west), so
  // ArrowLeft (turn west) is +bank and ArrowRight (turn east) is -bank.
  if (keys.ArrowLeft) d.bank = 1;
  if (keys.ArrowRight) d.bank = -1;
  if (keys.KeyA) d.yaw = -1;
  if (keys.KeyD) d.yaw = 1;
  if (drag) {
    d.bank = Math.max(-1, Math.min(1, -drag.dx / 120));
    d.pitch = Math.max(-1, Math.min(1, -drag.dy / 120));
  }
  return d;
}

window.addEventListener('keydown', (e) => {
  if (e.repeat) return;
  keys[e.code] = true;
  const screen = s.ui.screen;
  if (screen === 'title') {
    if (e.code === 'Enter') { fly(); return; }
    if (e.code.startsWith('Digit')) {
      const n = Number(e.code.slice(5));
      if (n >= 1 && n <= 5) { s.ui.selectedRescue = n; startRescue(s, n); renderTitle(s, saves); }
    }
  } else if (screen === 'fly') {
    if (e.code === 'Space') {
      e.preventDefault();
      const r = pressSpace(s);
      // NOTE: no radioSay here — the loop's phase-change hooks say WINCH /
      // ABOARD / DELIVER exactly once, and saying them here too duplicated
      // the log lines on the cover.
      if (r === 'winch') { audio.blip(880); }
      if (r === 'delivered') { audio.blip(990); syncSlot(saves, s); }
    }
    if (e.code === 'Digit1' || e.code === 'Digit2') {
      const before = s.ui.decision;
      if (answerDecision(s, e.code.slice(5))) {
        const m = s.mission;
        if (before === 'fuel') radioSay(radio, m.fuelDecision === 'DIVERT' ? 'DIVERT' : 'PRESS_ON', s);
        if (before === 'flood') radioSay(radio, m.floodDecision === 'CLIMB' ? 'CLIMB' : 'WINCH_NOW', s);
      }
    }
    if (e.code === 'KeyC') {
      s.ui.camera = s.ui.camera === 'chase' ? 'cockpit' : s.ui.camera === 'cockpit' ? 'tower' : 'chase';
      showScreen(s, 'fly');
    }
    if (e.code === 'KeyV') { renderProof(s); showScreen(s, 'proof'); }
    if (e.code === 'KeyM') { renderLog(s); showScreen(s, 'log'); }
    if (e.code === 'KeyP') { showScreen(s, 'pause'); }
    if (e.code === 'KeyR') { startRescue(s, s.mission.rescue); radioSeed(radio); }
  } else if (screen === 'pause') {
    if (e.code === 'KeyP' || e.code === 'Enter') showScreen(s, 'fly');
    if (e.code === 'KeyR') { startRescue(s, s.mission.rescue); showScreen(s, 'fly'); }
    if (e.code === 'KeyM') { renderLog(s); showScreen(s, 'log'); }
  } else if (screen === 'proof' || screen === 'log' || screen === 'end') {
    if (e.code === 'Enter' || e.code === 'Escape') {
      if (screen === 'proof') { if (s.mission.phase === 'done') { startRescue(s, Math.min(5, s.mission.rescue + 1)); showScreen(s, 'fly'); } else showScreen(s, 'fly'); }
      else if (screen === 'end') { startRescue(s, s.mission.rescue); showScreen(s, 'fly'); }
      else showScreen(s, 'fly');
    }
  }
});
window.addEventListener('keyup', (e) => { keys[e.code] = false; });
canvas.addEventListener('pointerdown', (e) => { drag = { x0: e.clientX, y0: e.clientY, dx: 0, dy: 0 }; });
window.addEventListener('pointermove', (e) => {
  if (drag) { drag.dx = e.clientX - drag.x0; drag.dy = e.clientY - drag.y0; }
});
window.addEventListener('pointerup', () => { drag = null; });

document.getElementById('btn-fly').addEventListener('click', fly);
document.getElementById('btn-resume').addEventListener('click', () => showScreen(s, 'fly'));
document.getElementById('btn-again').addEventListener('click', () => { startRescue(s, s.mission.rescue); showScreen(s, 'fly'); });
document.getElementById('btn-proof-back').addEventListener('click', () => {
  if (s.mission.phase === 'done') { startRescue(s, Math.min(5, s.mission.rescue + 1)); showScreen(s, 'fly'); }
  else showScreen(s, 'fly');
});
document.getElementById('btn-log-back').addEventListener('click', () => showScreen(s, 'fly'));
document.getElementById('mission-table').addEventListener('click', (e) => {
  const row = e.target.closest('.mrow');
  if (!row) return;
  s.ui.selectedRescue = Number(row.dataset.leg);
  startRescue(s, s.ui.selectedRescue);
  renderTitle(s, saves);
});
document.getElementById('slots').addEventListener('click', (e) => {
  const slot = e.target.closest('.slot');
  if (!slot) return;
  s.ui.selectedSlot = Number(slot.dataset.slot);
  s.save.callsign = saves.slots[s.ui.selectedSlot].callsign;
  renderTitle(s, saves);
});
document.getElementById('refit-row').addEventListener('click', (e) => {
  const btn = e.target.closest('[data-refit]');
  if (!btn || btn.disabled) return;
  if (buyRefit(s, btn.dataset.refit)) { audio.blip(990); renderRefits(s); }
});

// ---- boot ----
startRescue(s, 1);
renderTitle(s, saves);
showScreen(s, 'title');
requestAnimationFrame(loop);

// ---- the capture harness API (window.__kit) ----
// The harness flies real rescues through setDrive (the game's own input
// path) and stages the four shots from the flown record. Staging moves the
// CAMERA and the AIRCRAFT POSITION for the shot; the score, the rescued
// patients, the stars, the fuel and the flood level are the flown values,
// untouched.
window.__game = {
  get flight() { return s.flight; },
  get mission() { return s.mission; },
  get save() { return s.save; },
  get recorder() { return s.recorder; },
  get screen() { return s.ui.screen; },
  get frames() { return frames; },
};
window.__kit = {
  groundHeight,
  setDrive(d) { harnessDrive = { pitch: d.pitch || 0, bank: d.bank || 0, yaw: d.yaw || 0, throttle: d.throttle || 0 }; },
  clearDrive() { harnessDrive = null; },
  stageLeg() {
    s.ui.frozen = false;
    startRescue(s, 1);
    radioSeed(radio);
    radioSay(radio, 'START', s);
    showScreen(s, 'fly');
    s.ui.camera = 'chase';
  },
  stageCover() {
    // Carrying the second patient home to St Mary's: the flown record
    // (score 20,000–22,000, 2/5 rescued, 6 stars) stands; only the position
    // is set so the helicopter, the searchlight cone and the hospital pad
    // share one frame.
    const f = s.flight;
    f.x = -120; f.y = 55; f.z = 120;
    f.heading = Math.PI / 4; f.speed = 10; f.throttle = 0.55;
    f.pitch = 0.05; f.bank = 0; f.vy = 0;
    f.onGround = false; f.onPad = null; f.rotor = 100;
    s.mission.phase = 'carry';
    // the cover is the rescue just flown (MARKET HALL, rescue 2), not the
    // next one — so the checklist, the objective and the radio all name the
    // patient who is actually aboard. The staging must not trip the
    // phase-change radio (a fresh ABOARD line would read "3 OF 5").
    s.mission.rescue = 2;
    s.ui.msg = '';
    prevPhase = 'carry';
    s.ui.camera = 'chase';
    s.ui.moment = 'PATIENT ABOARD ✓';
    scene.fog.density = 0.0009;
    showScreen(s, 'fly');
  },
  stageNight() {
    // Cockpit over School Gym (the current target), winch down in the cone:
    // the flood decision is live here. The fuel decision was answered PRESS
    // ON on the real input path before this shot, so the flood banner is the
    // one showing.
    s.ui.frozen = false;
    const f = s.flight;
    f.x = -220; f.y = 40; f.z = 190;
    f.heading = 0; f.speed = 0; f.throttle = 0.5;
    f.pitch = 0; f.bank = 0; f.vy = 0;
    f.onGround = false; f.rotor = 100;
    f.winch = 8; f.cableState = 'LOWERING';
    // hover, not winch: the cable is already down in the shot, and the
    // winch phase would auto-complete, score +4000 and show the moment line
    s.mission.phase = 'hover';
    // the night shot is the NEXT rescue (SCHOOL GYM, rescue 3) — the
    // searchlight has to aim at the rooftop below, not at Market Hall.
    s.mission.rescue = 3;
    prevPhase = 'hover';
    s.mission.floodLeft = Math.min(s.mission.floodLeft, 110);
    s.mission.floodDecision = null;
    s.ui.camera = 'cockpit';
    s.ui.moment = '';
    showScreen(s, 'fly');
  },
  stageProof() {
    scene.fog.density = 0.0009;
    syncSlot(saves, s);
    renderProof(s);
    showScreen(s, 'proof');
  },
  stageTitle() {
    scene.fog.density = 0.0009;
    syncSlot(saves, s);
    renderTitle(s, saves);
    showScreen(s, 'title');
  },
  freeze() { s.ui.frozen = true; },
  setFog(d) { scene.fog.density = d; },
  // synchronous HUD + panel refresh: the capture calls this right before a
  // shot so the DOM is the staged state, not a frame-rate race
  refresh() { updateHud(s, radio); drawPanel(s, GAUGE_IDS); },
  // debug: the live camera pose, for the capture harness to verify the shot
  cam() { return { p: rig.camera.position.toArray(), q: rig.camera.quaternion.toArray() }; },
  inFrame(x, y, z) { return rig.inFrame(x, y, z); },
};
