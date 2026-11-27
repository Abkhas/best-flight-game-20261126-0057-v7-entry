// terrain.js — the Flooded City: a PLACE, not a course.
//
// Dark blue flood water with amber reflections, a grid of tower blocks with
// lit windows, six rooftop helipads (St Mary's Hospital + five rescue
// rooftops), streetlights drowning in the water, and the flood itself — a
// water plane that RISES as the clock runs down. The palette is deep navy
// water + warm amber windows + the white searchlight cone: saturated, never
// fog-grey. The searchlight cone is the brightest thing in the frame.
import * as THREE from 'three';
import { PADS, FILLERS, HOSPITAL } from './flight-model.js';
import { currentTarget } from './flight-model.js';
import { floodM } from './state.js';

function mat(color, emissive = 0x000000, ei = 0, rough = 0.85, metal = 0.05) {
  return new THREE.MeshStandardMaterial({ color, emissive, emissiveIntensity: ei, roughness: rough, metalness: metal });
}

function textSprite(text, color = '#ffd27f', size = 42) {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 96;
  const g = c.getContext('2d');
  g.font = `bold ${size}px "Courier New", monospace`;
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.shadowColor = '#000'; g.shadowBlur = 10;
  g.fillStyle = color;
  g.fillText(text, 256, 48);
  const tex = new THREE.CanvasTexture(c);
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
  sp.scale.set(60, 11, 1);
  return sp;
}

function facadeTexture() {
  // One dark facade with a grid of lit amber windows — every building in
  // the city shares it, so the city reads as inhabited at night.
  const c = document.createElement('canvas');
  c.width = 128; c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#0d1526';
  g.fillRect(0, 0, 128, 256);
  for (let y = 10; y < 246; y += 18) {
    for (let x = 10; x < 118; x += 18) {
      const lit = Math.random();
      if (lit < 0.55) {
        g.fillStyle = lit < 0.4 ? '#ffb347' : '#ffd27f';
        g.fillRect(x, y, 10, 12);
      } else if (lit < 0.7) {
        g.fillStyle = '#1d3a5a';
        g.fillRect(x, y, 10, 12);
      }
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.anisotropy = 4;
  return tex;
}

export function buildTerrain(scene, s) {
  const group = new THREE.Group();
  scene.add(group);
  const facade = facadeTexture();

  // --- sky dome: deep navy night ---
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(4500, 24, 16),
    new THREE.MeshBasicMaterial({ color: 0x050a1a, side: THREE.BackSide, fog: false }),
  );
  group.add(sky);

  // --- stars ---
  const starGeo = new THREE.BufferGeometry();
  const starPos = [];
  for (let i = 0; i < 900; i++) {
    const a = Math.random() * Math.PI * 2;
    const e = 0.12 + Math.random() * 1.2;
    const r = 4200;
    starPos.push(Math.cos(a) * Math.cos(e) * r, Math.sin(e) * r, Math.sin(a) * Math.cos(e) * r);
  }
  starGeo.setAttribute('position', new THREE.Float32BufferAttribute(starPos, 3));
  group.add(new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xcfe0ff, size: 1.6, sizeAttenuation: false, fog: false })));

  // --- moon: a bright disc low over the river ---
  const moon = new THREE.Mesh(
    new THREE.CircleGeometry(26, 32),
    new THREE.MeshBasicMaterial({ color: 0xf4f1de, fog: false }),
  );
  moon.position.set(-260, 190, -2760);
  moon.lookAt(0, 20, 0);
  group.add(moon);

  // --- the flood: one big dark-blue plane that RISES with the clock ---
  const water = new THREE.Mesh(
    new THREE.PlaneGeometry(1600, 1800, 1, 1),
    new THREE.MeshStandardMaterial({ color: 0x0a2a4a, emissive: 0x061a30, emissiveIntensity: 0.6, roughness: 0.22, metalness: 0.65 }),
  );
  water.rotation.x = -Math.PI / 2;
  water.position.set(0, floodM(s), -100);
  group.add(water);
  // drowned street: the road surface just under the water, visible through it
  const street = new THREE.Mesh(
    new THREE.PlaneGeometry(1600, 1800),
    new THREE.MeshStandardMaterial({ color: 0x11161f, roughness: 0.95 }),
  );
  street.rotation.x = -Math.PI / 2;
  street.position.set(0, 0.1, -100);
  group.add(street);

  // --- filler towers: the city grid ---
  for (const b of FILLERS) {
    const tower = new THREE.Mesh(new THREE.BoxGeometry(b.w, b.h, b.d), new THREE.MeshStandardMaterial({ map: facade, roughness: 0.9, metalness: 0.05 }));
    tower.position.set(b.x, b.h / 2, b.z);
    group.add(tower);
    // rooftop plant box + a red aircraft-warning beacon
    const plant = new THREE.Mesh(new THREE.BoxGeometry(4, 2.5, 4), mat(0x1a2436));
    plant.position.set(b.x + b.w / 4, b.h + 1.2, b.z);
    group.add(plant);
    const bc = new THREE.Mesh(new THREE.SphereGeometry(0.7, 8, 6), new THREE.MeshBasicMaterial({ color: 0xff3b30 }));
    bc.position.set(b.x - b.w / 4, b.h + 1.5, b.z);
    group.add(bc);
  }

  // --- the six helipad rooftops ---
  for (const p of PADS) buildPad(group, p);

  // --- streetlights drowning in the water: amber dots along the streets ---
  const lampGeo = new THREE.SphereGeometry(0.8, 8, 6);
  const lampMat = new THREE.MeshBasicMaterial({ color: 0xffb347 });
  const lamps = new THREE.InstancedMesh(lampGeo, lampMat, 120);
  const dummy = new THREE.Object3D();
  let li = 0;
  for (let i = 0; i < 120; i++) {
    const gx = -420 + (i % 12) * 76;
    const gz = -480 + Math.floor(i / 12) * 96;
    if (PADS.some((p) => Math.hypot(gx - p.x, gz - p.z) < 30)) continue;
    dummy.position.set(gx, 6, gz);
    dummy.updateMatrix();
    lamps.setMatrixAt(li++, dummy.matrix);
  }
  lamps.count = li;
  group.add(lamps);
  // a few boats adrift on the flood
  for (const [bx, bz] of [[-90, -120], [120, 60], [-40, 300], [260, -140]]) {
    const boat = new THREE.Mesh(new THREE.BoxGeometry(7, 1.6, 2.6), mat(0x8a94a8, 0x1a2436, 0.3));
    boat.position.set(bx, floodM(s) + 0.6, bz);
    boat.rotation.y = 0.6;
    group.add(boat);
  }

  // --- place labels floating over the city ---
  const labels = [
    ["ST MARY'S HOSPITAL · H", HOSPITAL.x, HOSPITAL.height + 14, HOSPITAL.z, '#ffd27f'],
    ['RIVERSIDE TOWER · B', -180, 38 + 14, -220, '#ffd27f'],
    ['MARKET HALL · C', 200, 30 + 14, -260, '#ffd27f'],
    ['SCHOOL GYM · D', -220, 26 + 14, 180, '#ffd27f'],
    ['GRAND HOTEL · E', 180, 48 + 14, 240, '#ffd27f'],
    ['FERRY TERMINAL · F', 0, 22 + 14, -420, '#ff9a3c'],
    ['FLOODED CITY — RIVERSIDE DISTRICT', 0, 66, -100, '#7fd8ff'],
  ];
  for (const [t, x, y, z, c] of labels) {
    const sp = textSprite(t, c, t.length > 24 ? 34 : 42);
    sp.position.set(x, y, z);
    group.add(sp);
  }

  // --- the searchlight target ring: a gold ring on the current rooftop ---
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(11, 0.8, 10, 40),
    new THREE.MeshBasicMaterial({ color: 0xffd27f, transparent: true, opacity: 0.95 }),
  );
  ring.rotation.x = Math.PI / 2;
  group.add(ring);

  return {
    group, water, ring,
    update(t) {
      water.position.y = floodM(s);
      const target = currentTarget(s);
      if (target) {
        ring.visible = true;
        ring.position.set(target.x, target.height + 0.6, target.z);
        ring.scale.setScalar(1 + Math.sin(t * 3) * 0.06);
        ring.material.opacity = 0.75 + Math.sin(t * 3) * 0.2;
      } else {
        ring.visible = false;
      }
    },
  };
}

function buildPad(group, p) {
  const g = new THREE.Group();
  g.position.set(p.x, 0, p.z);
  // the tower itself
  const tower = new THREE.Mesh(
    new THREE.BoxGeometry(32, p.height, 32),
    new THREE.MeshStandardMaterial({ color: 0x14203a, emissive: 0x0a1428, emissiveIntensity: 0.5, roughness: 0.9 }),
  );
  tower.position.y = p.height / 2;
  g.add(tower);
  // lit window bands on the tower faces
  const winMat = new THREE.MeshBasicMaterial({ color: 0xffb347 });
  for (let fl = 6; fl < p.height - 4; fl += 8) {
    for (const [wx, wz, ry] of [[-16.2, 0, -Math.PI / 2], [16.2, 0, Math.PI / 2], [0, -16.2, Math.PI], [0, 16.2, 0]]) {
      for (let k = -1; k <= 1; k++) {
        const win = new THREE.Mesh(new THREE.PlaneGeometry(3, 2.2), winMat);
        if (ry === 0 || ry === Math.PI) { win.position.set(k * 9, fl, wz); win.rotation.y = ry; }
        else { win.position.set(wx, fl, k * 9); win.rotation.y = ry; }
        g.add(win);
      }
    }
  }
  // the helipad: dark pad, white H circle, orange edge lights
  const pad = new THREE.Mesh(new THREE.CircleGeometry(11, 32), mat(0x2a3444, 0x11161f, 0.4));
  pad.rotation.x = -Math.PI / 2;
  pad.position.y = p.height + 0.15;
  g.add(pad);
  const hRing = new THREE.Mesh(new THREE.TorusGeometry(7.5, 0.5, 8, 32), new THREE.MeshBasicMaterial({ color: 0xffffff }));
  hRing.rotation.x = Math.PI / 2;
  hRing.position.y = p.height + 0.3;
  g.add(hRing);
  const hBar = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 9), new THREE.MeshBasicMaterial({ color: 0xffffff }));
  hBar.rotation.x = -Math.PI / 2;
  hBar.position.y = p.height + 0.3;
  g.add(hBar);
  const hBar2 = hBar.clone();
  hBar2.rotation.z = Math.PI / 2;
  hBar2.rotation.x = -Math.PI / 2;
  hBar2.position.y = p.height + 0.3;
  g.add(hBar2);
  const edgeGeo = new THREE.SphereGeometry(0.7, 8, 6);
  const edgeMat = new THREE.MeshBasicMaterial({ color: 0xff7a1e });
  const edges = new THREE.InstancedMesh(edgeGeo, edgeMat, 12);
  const dummy = new THREE.Object3D();
  for (let k = 0; k < 12; k++) {
    const a = (k / 12) * Math.PI * 2;
    dummy.position.set(Math.cos(a) * 11, p.height + 0.8, Math.sin(a) * 11);
    dummy.updateMatrix();
    edges.setMatrixAt(k, dummy.matrix);
  }
  g.add(edges);
  // red beacon + floodlight on the pad
  const beacon = new THREE.Mesh(new THREE.SphereGeometry(1.1, 10, 8), new THREE.MeshBasicMaterial({ color: 0xff3b30 }));
  beacon.position.set(14, p.height + 2, -14);
  g.add(beacon);
  const flood = new THREE.PointLight(0xffc27a, 140, 140);
  flood.position.set(0, p.height + 10, 0);
  g.add(flood);
  // the patient: a small figure on a stretcher beside the H (rescue pads only)
  if (p.id !== 'H') {
    const stretcher = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.4, 0.9), mat(0x8a94a8));
    stretcher.position.set(4, p.height + 0.6, 5);
    stretcher.rotation.y = 0.5;
    g.add(stretcher);
    const patient = new THREE.Mesh(new THREE.CapsuleGeometry(0.45, 1.4, 4, 8), new THREE.MeshStandardMaterial({ color: 0xff6a3c, emissive: 0xff6a3c, emissiveIntensity: 0.55 }));
    patient.rotation.z = Math.PI / 2;
    patient.position.set(4, p.height + 1.0, 5);
    g.add(patient);
    // a small orange signal flare light over the patient
    const flare = new THREE.PointLight(0xff7a1e, 60, 40);
    flare.position.set(4, p.height + 3, 5);
    g.add(flare);
  }
  group.add(g);
}
