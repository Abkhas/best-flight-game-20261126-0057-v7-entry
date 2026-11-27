// capture.mjs — 4-shot capture + checks for NIGHT MEDEVAC.
// Headless Chromium over CDP (Node built-in WebSocket), game/ served from
// localhost, three.js vendored. Run: node capture.mjs
// Output: screenshots/01-cover.jpg, 02-night.jpg, 03-proof.jpg, 04-title.jpg
//         contact-sheet.jpg + checks.json at the repo root (NOT in screenshots/,
//         so the dossier holds exactly the 4 judged images).
//
// The harness FLIES TWO REAL RESCUES through the game's own input path: a
// proportional controller sets window.__kit.drive (collective / pitch /
// bank / yaw) every poll and the physics + mission state machine do the
// rest — sweep the cone, hover over the pad, winch the patient aboard,
// carry them to St Mary's, deliver. The cover score (20,000–22,000) and
// the rescued patients (2/5) are earned in that flown run; only the camera
// position is staged.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawn, execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(ROOT, 'screenshots');
fs.mkdirSync(OUT, { recursive: true });
const PORT = 8337;
const CHROME = process.env.HOME + '/.cache/ms-playwright/chromium-1148/chrome-linux/chrome';
const BASE = `http://127.0.0.1:${PORT}/game/index.html`;
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.png': 'image/png', '.jpg': 'image/jpeg' };

const server = http.createServer((req, res) => {
  try {
    const url = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname);
    const file = path.join(ROOT, url);
    if (!file.startsWith(ROOT)) { res.writeHead(403); res.end(); return; }
    fs.readFile(file, (err, data) => {
      if (err) { res.writeHead(404); res.end('not found'); return; }
      res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream' });
      res.end(data);
    });
  } catch (e) { res.writeHead(500); res.end(String(e)); }
});
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const wrapAngle = (a) => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };

async function main() {
  await new Promise((r) => server.listen(PORT, '127.0.0.1', r));
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'medevac-'));
  const chrome = spawn(CHROME, [
    '--headless=new', '--no-sandbox', '--disable-gpu',
    '--use-gl=angle', '--use-angle=swiftshader',
    '--window-size=1280,993', '--hide-scrollbars',
    `--user-data-dir=${profile}`, '--remote-debugging-port=9231',
    '--enable-logging=stderr', 'about:blank',
  ], { stdio: ['ignore', 'ignore', 'pipe'] });
  let chromeLog = '';
  chrome.stderr.on('data', (d) => { chromeLog += d.toString(); });
  const checks = {};
  const check = (name, ok, detail = '') => {
    checks[name] = { pass: !!ok, detail: String(detail).slice(0, 300) };
    console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ' — ' + detail : ''}`);
  };
  const failedRequests = [];
  try {
    let targets = null;
    for (let i = 0; i < 40; i++) {
      await sleep(500);
      try { const r = await fetch('http://127.0.0.1:9231/json/list'); targets = await r.json(); if (targets?.length) break; } catch {}
    }
    if (!targets?.length) throw new Error('devtools never came up');
    const page = targets.find((t) => t.type === 'page');
    const ws = new WebSocket(page.webSocketDebuggerUrl);
    await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
    let id = 0; const pending = new Map();
    ws.onmessage = (ev) => { const m = JSON.parse(ev.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } };
    const send = (method, params = {}) => new Promise((res) => { const mid = ++id; pending.set(mid, res); ws.send(JSON.stringify({ id: mid, method, params })); });
    const evalJs = async (expr) => {
      const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
      if (r.result?.exceptionDetails) throw new Error('eval failed: ' + JSON.stringify(r.result.exceptionDetails).slice(0, 400));
      return r.result?.result?.value;
    };
    const shot = async (name) => {
      const r = await send('Page.captureScreenshot', { format: 'jpeg', quality: 88 });
      fs.writeFileSync(path.join(OUT, name), Buffer.from(r.result.data, 'base64'));
    };

    await send('Page.enable'); await send('Runtime.enable'); await send('Network.enable');
    const consoleErrors = [];
    const origOnMsg = ws.onmessage;
    ws.onmessage = (ev) => {
      const m = JSON.parse(ev.data);
      if (m.method === 'Network.loadingFailed') failedRequests.push(m.params?.errorText || 'failed');
      if (m.method === 'Network.responseReceived' && m.params?.response?.status >= 400) failedRequests.push(m.params.response.status + ' ' + m.params.response.url);
      if (m.method === 'Runtime.exceptionThrown') consoleErrors.push(JSON.stringify(m.params?.exceptionDetails).slice(0, 200));
      origOnMsg(ev);
    };
    await send('Page.navigate', { url: BASE });
    await sleep(5000);
    const setViewport = async (w, h) => {
      await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false });
      await sleep(1200);
    };
    await setViewport(640, 497);
    // wait for the first frames instead of sampling once: under load the
    // first poll can land at 4 frames while the game is rendering fine
    let bootFrames = 0;
    for (let i = 0; i < 10; i++) {
      bootFrames = await evalJs(`window.__game ? window.__game.frames : 0`);
      if (bootFrames > 5) break;
      await sleep(500);
    }
    check('boot: game object + first frames rendered', !!await evalJs(`!!window.__game`) && bootFrames > 5, `frames=${bootFrames}`);
    check('boot: title screen visible', await evalJs(`document.getElementById('title-screen').classList.contains('on')`));
    check('boot: 5 rescues listed on the rescue plan', await evalJs(`document.querySelectorAll('#mission-table .mrow').length === 5`));
    check('boot: 3 pilot slots on title', await evalJs(`document.querySelectorAll('#slots .slot').length === 3`));
    check('boot: turnaround refit row present', await evalJs(`document.getElementById('refit-row').textContent.includes('REFIT')`));
    check('boot: base card names St Mary\'s Hospital rooftop H', await evalJs(`document.querySelector('.base-card').textContent.includes("ST MARY'S HOSPITAL") && document.querySelector('.base-card').textContent.includes('ROOFTOP H')`));

    const state = () => evalJs(`(() => { const f = window.__game.flight, m = window.__game.mission, s = window.__game.save;
      return { x: f.x, y: f.y, z: f.z, speed: f.speed, vy: f.vy, heading: f.heading, throttle: f.throttle,
        fuel: f.fuel, rotor: f.rotor, winch: f.winch, onGround: f.onGround, crashed: f.crashed,
        hoverOff: f.hoverOff, searchOnTarget: f.searchOnTarget,
        phase: m.phase, rescued: m.rescued, stars: m.stars, floodLeft: m.floodLeft,
        score: s.score, rescuesFlown: s.rescuesFlown, screen: window.__game.screen,
        lastRescue: m.lastRescue, fuelDecision: m.fuelDecision, floodDecision: m.floodDecision }; })()`);
    const snapshot = () => evalJs(`(() => { const s = window.__game.save, m = window.__game.mission; return { callsign: s.callsign, score: s.score,
      rescuesFlown: s.rescuesFlown, rescued: m.rescued, stars: s.stars,
      flight: s.flightMinutes + ':' + Math.floor(s.flightSeconds) }; })()`);
    const legibility = async () => evalJs(`(() => {
      const problems = [];
      const els = document.querySelectorAll('.hud-box, #hud-msg, #hud-warn, #hud-decision, #hud-coach, #landing-check, #count-banner, #touchdown-plan, #proof-recorder, #radio-log, #checklist, #chart, #hud-wind, #hud-hint, .slot, .pcell, .scell, .controls, .big-btn, #title-screen h1, #title-screen h2, #proof-screen h1, #proof-screen h2, #end-screen h1, .mrow, .base-card, #refit-row');
      for (const el of els) {
        if (getComputedStyle(el).display === 'none') continue;
        const scr = el.closest('.screen');
        if (scr && getComputedStyle(scr).display === 'none') continue;
        if (el.closest('#hud') && getComputedStyle(document.getElementById('hud')).display === 'none') continue;
        if (el.closest('#panel') && getComputedStyle(document.getElementById('panel')).display === 'none') continue;
        const r = el.getBoundingClientRect();
        if (r.width === 0 || r.height === 0) continue;
        if (r.left < -1 || r.top < -1 || r.right > 1281 || r.bottom > 994) problems.push('out-of-frame ' + (el.id || el.className));
        if (el.scrollWidth > el.clientWidth + 1) problems.push('h-overflow ' + (el.id || el.className) + ' ' + el.scrollWidth + '>' + el.clientWidth);
      }
      return problems;
    })()`);
    const pressKey = async (code) => evalJs(`window.dispatchEvent(new KeyboardEvent('keydown', { code: '${code}' })); window.dispatchEvent(new KeyboardEvent('keyup', { code: '${code}' })); 'ok'`);

    // --- the helicopter controller: fly to a waypoint through the game's own
    // drive input. Bearing steers the bank, the collective chases a target
    // altitude, pitch chases a target forward speed that falls off near the
    // waypoint so the ship arrives slow enough to hover. ---
    async function flyTo(tx, ty, tz, until, timeoutMs, label) {
      const t0 = Date.now();
      let st = await state();
      let polls = 0;
      let intBank = 0;
      console.log(`[fly] ${label} start — pos=(${st.x.toFixed(0)},${st.y.toFixed(0)},${st.z.toFixed(0)}) phase=${st.phase} fuel=${st.fuel.toFixed(0)}`);
      while (Date.now() - t0 < timeoutMs) {
        st = await state();
        polls++;
        if (polls % 40 === 0) console.log(`[fly] ${label} poll ${polls} — pos=(${st.x.toFixed(0)},${st.y.toFixed(0)},${st.z.toFixed(0)}) spd=${st.speed.toFixed(1)} vy=${st.vy.toFixed(1)} phase=${st.phase} score=${st.score}`);
        if (st.crashed || st.screen === 'end') throw new Error(label + ' ended: crashed / ' + st.screen);
        if (until(st)) return st;
        const dx = tx - st.x, dz = tz - st.z;
        const distH = Math.hypot(dx, dz);
        // collective: lift off hard from the pad, then hold the target altitude
        const thrTarget = st.onGround ? 0.85 : clamp(0.5 + (ty - st.y) * 0.06, 0.28, 0.8);
        // pitch: fast en route, gentle near the pad, zero when hovering
        const spdTarget = st.onGround ? 0 : distH > 60 ? 24 : distH > 15 ? 10 : distH > 6 ? 4 : 0;
        const pitchCmd = clamp(spdTarget / 28, -1, 1);
        // bank from heading error to the target.
        // NOTE the model convention: positive bank DECREASES the heading
        // (turnRate = -g*tan(bank)/speed), so the bank command is the
        // NEGATIVE of the heading error.
        const bearing = Math.atan2(dx, -dz);
        const err = wrapAngle(bearing - st.heading);
        intBank = clamp(intBank + err * 0.02, -0.25, 0.25);
        const bankCmd = clamp(-(err * 1.1 + intBank), -1, 1);
        const thrCmd = clamp((thrTarget - st.throttle) * 3, -1, 1);
        await evalJs(`window.__kit.setDrive(${JSON.stringify({ pitch: pitchCmd, bank: distH < 4 ? 0 : bankCmd, yaw: 0, throttle: thrCmd })})`);
        await sleep(300);
      }
      throw new Error(label + ' timed out after ' + timeoutMs + 'ms — ' + JSON.stringify(st));
    }

    const HOSP = { x: 0, y: 54, z: 0 }; // 12 m above St Mary's pad (roof 42)
    const PADS = {
      B: { x: -180, y: 50, z: -220 }, // 12 m above Riverside Tower (roof 38)
      C: { x: 200, y: 42, z: -260 }, // 12 m above Market Hall (roof 30)
    };

    async function flyRescue(pad, label) {
      // --- to the rooftop: the searchlight finds the patient en route ---
      let st = await flyTo(pad.x, pad.y, pad.z, (s2) => s2.phase === 'hover', 240000, label + ' to the rooftop');
      check(`play: ${label} patient found in the cone (+1000)`, st.phase === 'hover' && st.score >= 1000, `phase=${st.phase} score=${st.score}`);
      // --- settle into a steady hover over the H ---
      st = await flyTo(pad.x, pad.y, pad.z, (s2) => {
        const d = Math.hypot(s2.x - pad.x, s2.z - pad.z);
        return s2.phase === 'hover' && d < 8 && Math.abs(s2.y - pad.y) < 3 && s2.speed < 2.5;
      }, 120000, label + ' hover settle');
      check(`play: ${label} steady hover over the pad`, st.phase === 'hover', `off=${Math.hypot(st.x - pad.x, st.z - pad.z).toFixed(1)} y=${st.y.toFixed(1)} spd=${st.speed.toFixed(1)}`);
      // --- SPACE lowers the winch; the patient comes aboard on its own ---
      await pressKey('Space');
      await sleep(500);
      st = await state();
      check(`play: ${label} winch lowering (phase winch)`, st.phase === 'winch', `phase=${st.phase}`);
      st = await flyTo(pad.x, pad.y, pad.z, (s2) => s2.phase === 'carry', 60000, label + ' winch up');
      check(`play: ${label} patient aboard for real (+4000)`, st.phase === 'carry' && st.score >= 5000, `phase=${st.phase} score=${st.score}`);
      // --- carry to St Mary's: hover over the hospital pad ---
      st = await flyTo(HOSP.x, HOSP.y, HOSP.z, (s2) => s2.phase === 'deliver', 240000, label + ' to St Mary\'s');
      check(`play: ${label} over the hospital pad (phase deliver)`, st.phase === 'deliver', `phase=${st.phase}`);
      const before = st.rescued;
      await pressKey('Space');
      await sleep(500);
      st = await state();
      // SPACE may need a second press if the hover drifted; retry once
      if (st.phase === 'deliver') { await flyTo(HOSP.x, HOSP.y, HOSP.z, (s2) => s2.phase === 'deliver' && Math.hypot(s2.x - HOSP.x, s2.z - HOSP.z) < 10 && s2.speed < 2.5, 60000, label + ' re-centre'); await pressKey('Space'); await sleep(500); st = await state(); }
      check(`play: ${label} delivered for real (rescued ${before + 1}/5)`, st.rescued === before + 1, `rescued=${st.rescued} score=${st.score}`);
      return st;
    }

    // --- RESCUE 1: Riverside Tower ---
    await evalJs(`window.__kit.stageLeg()`);
    await sleep(800);
    let st = await state();
    check('play: on the hospital pad, rotor spooling', st.onGround && st.rotor >= 0, `rotor=${st.rotor}`);
    st = await flyRescue(PADS.B, 'rescue 1');
    check('play: rescue 1 totals 10,000–11,000 (find + aboard + hover + deliver)', st.score >= 10000 && st.score <= 11000, `score=${st.score}`);
    check('play: fuel burned (not 100%)', st.fuel < 99, `fuel=${st.fuel}`);
    check('play: flood clock ticking (under 05:00)', st.floodLeft < 300 && st.floodLeft > 0, `floodLeft=${st.floodLeft}`);
    console.log(`[fuel] after rescue 1: ${st.fuel.toFixed(1)}% — floodLeft ${st.floodLeft.toFixed(0)}s`);

    // --- RESCUE 2: Market Hall ---
    st = await flyRescue(PADS.C, 'rescue 2');
    check('play: rescue 2 delivered (rescued 2/5)', st.rescued === 2, `rescued=${st.rescued} score=${st.score}`);
    check('play: two rescues total 20,000–22,000', st.score >= 20000 && st.score <= 22000, `score=${st.score}`);
    check('play: stars earned (4–6 of 15)', st.stars >= 4 && st.stars <= 6, `stars=${st.stars}`);
    console.log(`[fuel] after rescue 2: ${st.fuel.toFixed(1)}% — floodLeft ${st.floodLeft.toFixed(0)}s — cover needs fuel <45% for the BINGO banner`);

    // --- SHOT 1: cover — chase view, helicopter carrying the patient home ---
    await setViewport(1280, 993);
    await evalJs(`window.__kit.stageCover()`);
    await sleep(1200);
    await evalJs(`window.__kit.refresh()`);
    const hospLabel = await evalJs(`window.__kit.inFrame(0, 56, 0)`);
    const hospPad = await evalJs(`window.__kit.inFrame(0, 42, 0)`);
    await shot('01-cover.jpg');
    await evalJs(`window.__kit.freeze()`);
    const snap0 = await snapshot();
    check('cover: St Mary\'s Hospital label ahead in frame', hospLabel.visible, JSON.stringify(hospLabel));
    check('cover: hospital helipad ahead in frame', hospPad.visible, JSON.stringify(hospPad));
    check('cover: earned score on the HUD (matches the flown record)', await evalJs(
      `document.getElementById('hud-score-v').textContent.replace(/,/g,'') === String(window.__game.save.score) && window.__game.save.score >= 20000 && window.__game.save.score <= 22000`), `score=${snap0.score}`);
    check('cover: score box does not overlap the flood box', await evalJs(
      `(() => { const a = document.getElementById('hud-score').getBoundingClientRect(); const b = document.getElementById('hud-storm').getBoundingClientRect(); return a.right + 4 <= b.left; })()`));
    check('cover: rescued progress on the HUD (RESCUED 2 / 5)', await evalJs(`document.getElementById('hud-score-sub').textContent`) === 'RESCUED 2 / 5 · STARS ' + (await evalJs('window.__game.save.stars')) + ' / 15', await evalJs(`document.getElementById('hud-score-sub').textContent`));
    check('cover: flood timer on the HUD (counts down from 05:00)', await evalJs(`document.getElementById('hud-storm-v').textContent`) !== '05:00', await evalJs(`document.getElementById('hud-storm-v').textContent`));
    check('cover: HUD shows altitude + speed + heading + rotor', await evalJs(
      `['hud-alt-v','hud-spd-v','hud-hdg-v','hud-rpm-v'].every(id => document.getElementById(id).textContent.trim() !== '0' && document.getElementById(id).textContent.trim() !== '0%')`));
    check('cover: objective shows live distance to the hospital', await evalJs(`document.getElementById('hud-obj-sub').textContent.includes('M')`), await evalJs(`document.getElementById('hud-obj-sub').textContent`));
    check('cover: radio log has the named voice (FLOOD CONTROL · MARA)', await evalJs(`document.getElementById('radio-log').textContent.includes('FLOOD CONTROL')`));
    check('cover: rescue checklist visible with steps ticked', await evalJs(`document.querySelectorAll('#checklist .cline.done').length >= 3`));
    check('cover: fuel decision banner visible (BINGO fuel, real choice)', await evalJs(
      `document.getElementById('hud-decision').style.display === 'block' && document.getElementById('hud-decision').textContent.includes('FUEL LOW')`),
      await evalJs(`document.getElementById('hud-decision').textContent`));
    check('legibility: cover (no overflow / overlap / out-of-frame)', (await legibility()).length === 0, JSON.stringify(await legibility()));
    check('cover: ONE big moment line visible (PATIENT ABOARD ✓)', await evalJs(
      `document.getElementById('hud-moment').style.display === 'block' && document.getElementById('hud-moment').textContent.includes('PATIENT ABOARD')`),
      await evalJs(`document.getElementById('hud-moment').textContent`));
    check('cover: full gauge panel shown in the chase frame', await evalJs(
      `getComputedStyle(document.getElementById('panel')).display === 'flex'`));
    check('cover: coaching banner names MARA + the live decision', await evalJs(
      `document.getElementById('hud-coach').textContent.includes('MARA') && (document.getElementById('hud-coach').textContent.includes('FUEL LOW') || document.getElementById('hud-coach').textContent.includes('ST MARY'))`),
      await evalJs(`document.getElementById('hud-coach').textContent`));
    check('cover: hover-check panel reads live numbers against targets', await evalJs(
      `document.getElementById('landing-check').textContent.includes('HOVER CHECK') && document.getElementById('landing-check').textContent.includes('M')`));

    // --- answer the fuel decision on the real input path, then the night shot ---
    await pressKey('Digit2');
    await sleep(400);
    st = await state();
    check('play: fuel decision answers on the real input path (Digit2 = PRESS ON)', st.fuelDecision === 'PRESS ON', `decision=${st.fuelDecision}`);

    // --- SHOT 2: cockpit over School Gym, winch down, flood decision live ---
    await evalJs(`window.__kit.stageNight()`);
    await sleep(2500);
    await evalJs(`window.__kit.refresh()`);
    await shot('02-night.jpg');
    const snap1 = await snapshot();
    check('legibility: night shot', (await legibility()).length === 0, JSON.stringify(await legibility()));
    check('polish: no radio line truncates (scrollWidth fits)', await evalJs(
      `[...document.querySelectorAll('#radio-log .rline')].every(el => el.scrollWidth <= el.clientWidth + 1)`),
      await evalJs(`[...document.querySelectorAll('#radio-log .rline')].map(el => el.textContent + ' ' + el.scrollWidth + '/' + el.clientWidth).join(' | ')`));
    check('polish: big moment line hidden in the cockpit shot (cover only)', await evalJs(
      `getComputedStyle(document.getElementById('hud-moment')).display === 'none'`));
    check('polish: flood decision banner visible (2nd decision)', await evalJs(
      `document.getElementById('hud-decision').style.display === 'block' && document.getElementById('hud-decision').textContent.includes('FLOOD')`),
      await evalJs(`document.getElementById('hud-decision').textContent`));
    check('polish: flood decision answers on the real input path (Digit2 = WINCH NOW)', await evalJs(
      `window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Digit2' })); window.__game.mission.floodDecision === 'WINCH NOW'`),
      await evalJs(`window.__game.mission.floodDecision`));
    check('polish: coaching banner tells the pilot what to do', await evalJs(
      `document.getElementById('hud-coach').textContent.length > 10`),
      await evalJs(`document.getElementById('hud-coach').textContent`));
    check('polish: chart inset names the city (pads + water level + route)', await evalJs(
      `document.querySelector('#chart .rhead').textContent.includes('CHART') && (() => { const c = document.getElementById('chart-c'); const g = c.getContext('2d'); const d = g.getImageData(0,0,c.width,c.height).data; let lit = 0; for (let i = 0; i < d.length; i += 40) if (d[i]+d[i+1]+d[i+2] > 60) lit++; return lit > 5; })()`));
    check('play: cockpit panel lit (8 gauges drawn)', await evalJs(
      `['g-att','g-spd','g-alt','g-vs','g-hdg','g-fuel','g-rotor','g-winch'].every(id => { const c = document.getElementById(id); const g = c.getContext('2d'); const d = g.getImageData(0,0,c.width,c.height).data; let lit = 0; for (let i = 0; i < d.length; i += 400) if (d[i]+d[i+1]+d[i+2] > 60) lit++; return lit > 8; })`));

    // --- SHOT 3: proof screen ---
    await evalJs(`window.__kit.stageProof()`);
    await sleep(700);
    await evalJs(`window.__kit.refresh()`);
    await shot('03-proof.jpg');
    const snap2 = await snapshot();
    check('legibility: proof screen', (await legibility()).length === 0, JSON.stringify(await legibility()));
    check('proof: 6 honest debrief cells shown', await evalJs(`document.querySelectorAll('.pcell').length === 6`));
    check('proof: total score cell shows the session score', await evalJs(
      `document.querySelector('.pcell:nth-child(1) .val').textContent.replace(/,/g,'') === String(${snap2.score})`));
    check('proof: hover offset + winch cable + patients shown', await evalJs(
      `document.querySelector('.pcell:nth-child(2) .val').textContent.includes('M') && document.querySelector('.pcell:nth-child(3) .val').textContent.includes('M') && document.querySelector('.pcell:nth-child(4) .val').textContent.includes('/ 5')`));
    check('proof: session medal + rank + BEST score shown (real values)', await evalJs(
      `document.getElementById('proof-medal').textContent.replace(/,/g,'').includes('BEST SCORE ' + ${snap2.score}) && document.getElementById('proof-medal').textContent.includes('SILVER')`));
    check('proof: rank letter computed from the session', await evalJs(
      `document.getElementById('proof-medal').textContent.includes('RANK B')`));
    check('proof: debrief headline names the delivered rescue', await evalJs(
      `document.getElementById('proof-headline').textContent.includes('MARKET HALL')`),
      await evalJs(`document.getElementById('proof-headline').textContent`));
    check('proof: incident line from the record', await evalJs(
      `document.getElementById('proof-incident').textContent.includes('INCIDENT LOG')`),
      await evalJs(`document.getElementById('proof-incident').textContent`));
    check('polish: flight recorder chart drawn from the real time-series', await evalJs(
      `(() => { const c = document.getElementById('recorder-chart'); const g = c.getContext('2d'); const d = g.getImageData(0,0,c.width,c.height).data; let gold = 0, blue = 0; for (let i = 0; i < d.length; i += 16) { if (d[i] > 200 && d[i+1] > 180) gold++; if (d[i+2] > 180 && d[i] < 150) blue++; } return gold > 10 && blue > 10; })()`));
    check('polish: hover plan shows 4 measured numbers', await evalJs(
      `['HOVER OFF','WINCH CABLE','FUEL LEFT','FLOOD LEVEL'].every(t => document.getElementById('touchdown-plan').textContent.includes(t)) && document.getElementById('touchdown-plan').textContent.includes('M')`),
      await evalJs(`document.getElementById('touchdown-plan').textContent.replace(/\\s+/g, ' ')`));
    check('proof: all 5 rescues show a score/state', await evalJs(
      `document.querySelectorAll('#proof-sorties .scell').length === 5 && document.getElementById('proof-sorties').textContent.includes('MARKET HALL')`));
    check('proof: pilot-log progress line in the debrief note', await evalJs(
      `document.getElementById('proof-note').textContent.includes('PILOT LOG — RESCUED 2 / 5')`));
    check('proof: persistent top + bottom bars visible', await evalJs(
      `getComputedStyle(document.getElementById('pbar-top')).display === 'flex' && getComputedStyle(document.getElementById('pbar-bottom')).display === 'flex'`));

    // --- SHOT 4: title screen ---
    await evalJs(`window.__kit.stageTitle()`);
    await sleep(700);
    await evalJs(`window.__kit.refresh()`);
    await shot('04-title.jpg');
    const snap3 = await snapshot();
    check('legibility: title screen', (await legibility()).length === 0, JSON.stringify(await legibility()));
    check('title: 5 rescues with different goals listed', await evalJs(
      `['RIVERSIDE TOWER','MARKET HALL','SCHOOL GYM','GRAND HOTEL','FERRY TERMINAL'].every(n => document.getElementById('mission-table').textContent.includes(n))`));
    check('title: rescue 1 shows its earned score', await evalJs(
      `document.getElementById('mission-table').textContent.includes('11,000 PTS') || document.getElementById('mission-table').textContent.includes('10,000 PTS')`));
    check('title: turnaround refit row visible (live points)', await evalJs(
      `document.getElementById('refit-row').textContent.includes('REFIT POINTS: ' + window.__game.mission.refitPoints)`));
    check('title: persistent top + bottom bars visible', await evalJs(
      `getComputedStyle(document.getElementById('pbar-top')).display === 'flex' && getComputedStyle(document.getElementById('pbar-bottom')).display === 'flex'`));
    check('title: top bar shows the session score', await evalJs(
      `document.getElementById('pbar-top-r').textContent.replace(/,/g,'').includes('SCORE ' + ${snap3.score})`));
    check('polish: count banner in the largest numerals (5 · 5 · 15)', await evalJs(
      `[...document.querySelectorAll('#count-banner b')].map(b => b.textContent).join(',') === '5,5,15'`),
      await evalJs(`document.getElementById('count-banner').textContent`));

    // --- Consistency: proof and title show the same pilot record ---
    const same = snap2.callsign === snap3.callsign && snap2.rescued === snap3.rescued
      && snap2.stars === snap3.stars && snap2.rescuesFlown === snap3.rescuesFlown
      && snap2.score === snap3.score;
    check('consistency: proof vs title record identical', same, JSON.stringify([snap2, snap3]));

    // --- Console / network ---
    await sleep(300);
    const errs = chromeLog.split('\n').filter((l) => /Uncaught|net::ERR_|Failed to load resource/.test(l));
    check('zero console errors', errs.length === 0 && consoleErrors.length === 0, [...errs.slice(0, 2), ...consoleErrors.slice(0, 2)].join(' | '));
    check('zero failed network requests', failedRequests.length === 0, failedRequests.slice(0, 3).join(' | '));

    // --- Files exist + size limits (gate: each ≤256 KiB) ---
    for (const f of ['01-cover.jpg', '02-night.jpg', '03-proof.jpg', '04-title.jpg']) {
      const st2 = fs.statSync(path.join(OUT, f));
      check(`file: ${f} exists (${Math.round(st2.size / 1024)} KB, ≤256 KiB)`, st2.size > 20000 && st2.size <= 262144, `${st2.size} bytes`);
    }

    // --- Contact sheet: cover large on top, 3 small below (PIL), at repo root ---
    const sheetOk = await new Promise((res) => {
      execFile('python3', ['-c', `
from PIL import Image
import os
out = r'${OUT}'
root = r'${ROOT}'
cover = Image.open(os.path.join(out, '01-cover.jpg')).convert('RGB').resize((1280, 800))
print('cover size', Image.open(os.path.join(out, '01-cover.jpg')).size)
small = [Image.open(os.path.join(out, f)).convert('RGB').resize((416, 260)) for f in ['02-night.jpg', '03-proof.jpg', '04-title.jpg']]
sheet = Image.new('RGB', (1280, 800 + 8 + 260), (16, 16, 16))
sheet.paste(cover, (0, 0))
for i, im in enumerate(small):
    sheet.paste(im, (i * 424 + 4, 808))
sheet.save(os.path.join(root, 'contact-sheet.jpg'), quality=88)
print('sheet', sheet.size)
`], (err, stdout, stderr) => { if (err) console.log('sheet build failed:', stderr); else console.log(stdout.trim()); res(!err); });
    });
    check('contact sheet built', sheetOk && fs.existsSync(path.join(ROOT, 'contact-sheet.jpg')));

    fs.writeFileSync(path.join(ROOT, 'checks.json'), JSON.stringify({ shots: [snap0, snap1, snap2, snap3], checks }, null, 2));
    const fails = Object.values(checks).filter((c) => !c.pass).length;
    console.log(`\n${fails} FAILURES`);
    if (fails) process.exitCode = 1;
  } finally {
    chrome.kill();
    try { fs.rmSync(profile, { recursive: true, force: true }); } catch {}
    server.close();
  }
}
main().catch((e) => { console.error(e); process.exit(1); });
