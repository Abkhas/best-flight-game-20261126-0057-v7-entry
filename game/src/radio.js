// radio.js — the radio log with a NAMED voice: FLOOD CONTROL · MARA.
//
// Every line is a real event (a find, a winch, a deliver, a decision), never
// filler, and every line is short enough to fit its box without truncating —
// the v5 polish lesson. The log keeps the last 4 lines.
const LINES = {
  FIND: (s) => `MARA · CONE ON THE PATIENT — HOLD THE HOVER`,
  WINCH: () => 'MEDEVAC 7 WINCH DOWN — HOLD HER STEADY',
  ABOARD: (s) => `MARA · PATIENT ABOARD — ${s.mission.rescued + 1} OF 5, FLY HOME`,
  DELIVER: (s) => `MARA · PATIENT SAFE — ${s.mission.rescued} OF 5 RESCUED`,
  FUEL_DECISION: () => 'MARA · FUEL LOW — DIVERT OR PRESS ON, YOUR CALL',
  FLOOD_DECISION: () => 'MARA · WATER RISING — CLIMB OR WINCH NOW',
  DIVERT: () => 'MEDEVAC 7 DIVERTING TO ST MARY\u2019S — FUEL FIRST',
  PRESS_ON: () => 'MEDEVAC 7 PRESSING ON — WATCH THE FUEL',
  CLIMB: () => 'MEDEVAC 7 CLIMBING CLEAR OF THE ROOFTOPS',
  WINCH_NOW: () => 'MEDEVAC 7 WINCHING NOW — NO WAITING',
  CRASH: () => 'MARA · MEDEVAC 7 DOWN — SEND THE BOAT TEAM',
  START: () => 'MARA · MEDEVAC 7, ST MARY\u2019S — CONE ON, GO FIND THEM',
};

export function createRadio() {
  return { lines: [] };
}

export function radioSay(radio, key, s) {
  const fn = LINES[key];
  if (!fn) return;
  const text = fn(s);
  const who = text.startsWith('MARA') ? 'twr' : text.startsWith('MEDEVAC 7') ? 'plt' : 'sys';
  radio.lines.push({ who, text });
  if (radio.lines.length > 4) radio.lines.shift();
}

export function radioSeed(radio) {
  radio.lines = [
    { who: 'twr', text: 'MARA · MEDEVAC 7, ST MARY\u2019S — CONE ON' },
    { who: 'twr', text: 'MARA · WATER RISING — KEEP THE CONE ON THE ROOF' },
    { who: 'plt', text: 'MEDEVAC 7 · ROTOR UP, SWEEPING FOR PATIENTS' },
  ];
}

export function renderRadio(radio, el) {
  el.innerHTML = '<div class="rhead">RADIO · FLOOD CONTROL · MARA</div>' + radio.lines.map((l) =>
    `<div class="rline ${l.who}">${l.text}</div>`).join('');
}
