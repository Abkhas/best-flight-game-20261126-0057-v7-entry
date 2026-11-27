// chart.js — the flooded-city chart: a top-down map of the Riverside
// District with the six rooftop helipads, the flood water level, the
// rooftop clearances and the helicopter's dot. One job: draw the chart from
// the state, same numbers as the HUD.
import { PADS, HOSPITAL } from './flight-model.js';
import { currentTarget } from './flight-model.js';
import { floodM, floodClearance } from './state.js';

export function drawChart(s, canvas) {
  const g = canvas.getContext('2d');
  const W = canvas.width, H = canvas.height;
  g.clearRect(0, 0, W, H);
  // flood water background
  g.fillStyle = '#0a2036';
  g.fillRect(0, 0, W, H);
  // city grid: x from -450 (left) to +450 (right), z from +500 (bottom) to -500 (top)
  const zToY = (z) => H - ((z + 500) / 1000) * H;
  const xToX = (x) => ((x + 450) / 900) * W;
  // dry blocks: a few high streets still above the water
  g.fillStyle = '#1a2a44';
  for (let i = 0; i < 5; i++) g.fillRect(8 + i * 36, 10 + (i % 2) * 50, 22, 30);
  // the river running north through the city
  g.fillStyle = '#123a5c';
  g.fillRect(xToX(-40), 0, xToX(40) - xToX(-40), H);
  // helipads
  const target = currentTarget(s);
  for (const p of PADS) {
    const px = xToX(p.x), py = zToY(p.z);
    const isTarget = target && target.id === p.id;
    const isHospital = p.id === 'H';
    g.fillStyle = isHospital ? '#ffd27f' : isTarget ? '#ff7a1e' : '#e86a1e';
    g.fillRect(px - 5, py - 5, 10, 10);
    g.fillStyle = '#06121f';
    g.font = 'bold 8px "Courier New", monospace';
    g.textAlign = 'center';
    g.fillText(p.id, px, py + 3);
    g.fillStyle = '#ffd27f';
    g.font = 'bold 8px "Courier New", monospace';
    g.textAlign = 'left';
    g.fillText(`${p.id} ${Math.round(floodClearance(s, p.height))}M`, px + 7, py + 3);
  }
  // route line: helicopter -> current target
  if (target) {
    g.strokeStyle = 'rgba(255,210,127,0.8)'; g.lineWidth = 1.5;
    g.setLineDash([4, 3]);
    g.beginPath();
    g.moveTo(xToX(s.flight.x), zToY(s.flight.z));
    g.lineTo(xToX(target.x), zToY(target.z));
    g.stroke();
    g.setLineDash([]);
  }
  // flood level bar at the bottom
  const wl = floodM(s);
  g.fillStyle = '#ff5d5d';
  g.font = 'bold 9px "Courier New", monospace';
  g.textAlign = 'left';
  g.fillText(`WATER +${wl.toFixed(1)} M · FERRY 22 M`, 4, H - 4);
  // the helicopter's dot + heading tick
  const fx = xToX(s.flight.x), fy = zToY(s.flight.z);
  g.fillStyle = '#ffffff';
  g.beginPath(); g.arc(fx, fy, 4, 0, Math.PI * 2); g.fill();
  g.strokeStyle = '#ffffff'; g.lineWidth = 2;
  g.beginPath();
  g.moveTo(fx, fy);
  g.lineTo(fx + Math.sin(s.flight.heading) * 9, fy - Math.cos(s.flight.heading) * 9);
  g.stroke();
}
