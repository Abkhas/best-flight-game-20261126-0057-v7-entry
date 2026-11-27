// helicopter.js — the rescue helicopter "MEDEVAC 7", built from primitives
// so the aircraft LOOKS built: a red/white MEDEVAC fuselage, a tail boom, a
// four-blade main rotor with a blur disc, a tail rotor, skids, nav lights,
// and the searchlight — a visible cone + spotlight that sweeps down to the
// rooftop below. One job: build the mesh and pose it from the flight state.
import * as THREE from 'three';
import { currentTarget } from './flight-model.js';

function mat(color, emissive = 0x000000, ei = 0, rough = 0.6) {
  return new THREE.MeshStandardMaterial({ color, emissive, emissiveIntensity: ei, roughness: rough, metalness: 0.15 });
}

function liveryTexture() {
  // Fuselage side livery: red cheatline + "NIGHT MEDEVAC · MEDEVAC 7".
  const c = document.createElement('canvas');
  c.width = 1024; c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#f2f5f7';
  g.fillRect(0, 0, 1024, 128);
  g.fillStyle = '#d92038';
  g.fillRect(0, 78, 1024, 22);
  g.fillStyle = '#0e2a44';
  g.font = 'bold 52px "Arial Narrow", sans-serif';
  g.textBaseline = 'middle';
  g.fillText('NIGHT MEDEVAC', 30, 46);
  g.font = 'bold 34px "Courier New", monospace';
  g.fillStyle = '#d92038';
  g.fillText('MEDEVAC 7', 700, 46);
  const tex = new THREE.CanvasTexture(c);
  tex.anisotropy = 4;
  return tex;
}

export function buildHelicopter(scene) {
  const group = new THREE.Group();
  const red = mat(0xd92038);
  const white = mat(0xf2f5f7);
  const dark = mat(0x1d2637);
  const grey = mat(0x8a94a8);

  // fuselage: a long rounded body, white with a red belly stripe
  const fus = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.4, 7.5, 14), white);
  fus.rotation.x = Math.PI / 2;
  group.add(fus);
  const belly = new THREE.Mesh(new THREE.CylinderGeometry(1.42, 1.42, 7.5, 14, 1, true, Math.PI, Math.PI), red);
  belly.rotation.x = Math.PI / 2;
  belly.rotation.z = Math.PI;
  belly.position.y = -0.02;
  group.add(belly);
  // livery boards on both flanks
  const liv = liveryTexture();
  for (const side of [-1, 1]) {
    const board = new THREE.Mesh(
      new THREE.PlaneGeometry(6.5, 0.85),
      new THREE.MeshBasicMaterial({ map: liv }),
    );
    board.position.set(side * 1.42, 0.15, 0.3);
    board.rotation.y = side * Math.PI / 2;
    group.add(board);
  }
  // nose + cockpit glass
  const nose = new THREE.Mesh(new THREE.SphereGeometry(1.4, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2), white);
  nose.rotation.x = Math.PI / 2;
  nose.position.z = -3.75;
  group.add(nose);
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x0a1a2a, emissive: 0x2a5a8a, emissiveIntensity: 0.9, roughness: 0.2, metalness: 0.4 });
  const glass = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.9, 0.5), glassMat);
  glass.position.set(0, 0.55, -3.9);
  glass.rotation.x = -0.35;
  group.add(glass);
  // tail boom + fin + endplate
  const boom = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 1.0, 6.5, 10), white);
  boom.rotation.x = Math.PI / 2;
  boom.position.set(0, 0.35, 6.8);
  group.add(boom);
  const fin = new THREE.Mesh(new THREE.BoxGeometry(0.25, 2.6, 1.8), red);
  fin.position.set(0, 1.6, 9.6);
  group.add(fin);
  // tail rotor (spinning, on the fin)
  const tailRotor = new THREE.Group();
  tailRotor.position.set(0.35, 1.6, 9.9);
  for (let b = 0; b < 2; b++) {
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.0, 0.06), dark);
    blade.rotation.z = (b * Math.PI) / 2;
    tailRotor.add(blade);
  }
  group.add(tailRotor);

  // main rotor mast + four blades + blur disc
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 1.4, 8), dark);
  mast.position.set(0, 2.0, 0);
  group.add(mast);
  const rotor = new THREE.Group();
  rotor.position.set(0, 2.7, 0);
  for (let b = 0; b < 4; b++) {
    const blade = new THREE.Mesh(new THREE.BoxGeometry(9.5, 0.12, 0.55), dark);
    blade.position.x = 0;
    const holder = new THREE.Group();
    holder.rotation.y = (b * Math.PI) / 2;
    const bl = blade.clone();
    bl.position.x = 4.9;
    holder.add(bl);
    const tip = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.14, 0.55), red);
    tip.position.x = 9.4;
    holder.add(tip);
    rotor.add(holder);
  }
  const hub = new THREE.Mesh(new THREE.SphereGeometry(0.4, 10, 8), grey);
  rotor.add(hub);
  const disc = new THREE.Mesh(
    new THREE.CircleGeometry(5.0, 32),
    new THREE.MeshBasicMaterial({ color: 0x9aa8b8, transparent: true, opacity: 0.10, side: THREE.DoubleSide }),
  );
  disc.rotation.x = -Math.PI / 2;
  rotor.add(disc);
  group.add(rotor);

  // skids
  for (const side of [-1, 1]) {
    const skid = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 5.5, 8), dark);
    skid.rotation.x = Math.PI / 2;
    skid.position.set(side * 1.1, -1.7, 0);
    group.add(skid);
    for (const gz of [-2, 1.5]) {
      const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 1.0, 6), dark);
      strut.position.set(side * 1.1, -1.2, gz);
      group.add(strut);
    }
  }
  // rescue hoist drum on the starboard side + the winch cable
  const hoist = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 0.5, 10), grey);
  hoist.rotation.z = Math.PI / 2;
  hoist.position.set(1.5, -0.6, 0.5);
  group.add(hoist);
  const cableGeo = new THREE.BufferGeometry();
  cableGeo.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 0, -1, 0], 3));
  const cable = new THREE.Line(cableGeo, new THREE.LineBasicMaterial({ color: 0xffd27f }));
  cable.position.set(1.5, -0.8, 0.5);
  cable.frustumCulled = false;
  group.add(cable);
  const hook = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.5, 0.35), mat(0xffd27f, 0x431505, 0.5));
  hook.position.set(1.5, -1.6, 0.5);
  group.add(hook);

  // nav lights: red port, green starboard, white tail + belly strobe
  for (const [x, col] of [[-5.0, 0xff3b30], [5.0, 0x37d67a]]) {
    const l = new THREE.Mesh(new THREE.SphereGeometry(0.2, 8, 6), new THREE.MeshBasicMaterial({ color: col }));
    l.position.set(x, 0.4, 0);
    group.add(l);
  }
  const tailLight = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffffff }));
  tailLight.position.set(0, 2.4, 10.1);
  group.add(tailLight);

  // --- THE SEARCHLIGHT: a visible cone + spotlight under the nose ---
  const lightGroup = new THREE.Group();
  lightGroup.position.set(0, -0.9, -3.2);
  group.add(lightGroup);
  const coneGeo = new THREE.ConeGeometry(7, 34, 24, 1, true);
  coneGeo.translate(0, -17, 0); // apex at the group origin, base 34 m out
  const cone = new THREE.Mesh(coneGeo, new THREE.MeshBasicMaterial({
    color: 0xfff2c0, transparent: true, opacity: 0.16,
    side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
  }));
  cone.rotation.x = -Math.PI / 2; // cone extends along +Z; lookAt aims it
  lightGroup.add(cone);
  const spot = new THREE.SpotLight(0xfff2c0, 900, 160, 0.24, 0.45, 1.0);
  spot.position.set(0, 0, 0);
  lightGroup.add(spot);
  const spotTarget = new THREE.Object3D();
  scene.add(spotTarget);
  spot.target = spotTarget;
  const lens = new THREE.Mesh(new THREE.SphereGeometry(0.35, 8, 6), new THREE.MeshBasicMaterial({ color: 0xfff2c0 }));
  lightGroup.add(lens);
  // a lit pool where the cone lands
  const pool = new THREE.Mesh(
    new THREE.CircleGeometry(6.5, 24),
    new THREE.MeshBasicMaterial({ color: 0xfff2c0, transparent: true, opacity: 0.28, blending: THREE.AdditiveBlending, depthWrite: false }),
  );
  pool.rotation.x = -Math.PI / 2;
  scene.add(pool);

  scene.add(group);
  return {
    group, rotor, tailRotor, cone, spot, spotTarget, pool, cable, hook,
    update(s, dt) {
      const f = s.flight;
      group.position.set(f.x, f.y + 1.5, f.z);
      group.rotation.set(0, f.heading, 0);
      group.rotation.x = f.pitch;
      group.rotation.z = f.bank;
      // the nose camera sits inside the searchlight cone: hide the cone
      // mesh in cockpit view (the spotlight + pool still light the pad)
      cone.visible = s.ui.camera !== 'cockpit';
      // rotors spin with the rotor RPM
      const spin = (f.rotor / 100) * 42 * dt;
      rotor.rotation.y += spin;
      tailRotor.rotation.x += spin * 2.2;
      // searchlight: aim at the current rooftop, sweeping side to side
      const target = currentTarget(s);
      if (target) {
        const sweepX = target.x + Math.sin(f.time * 0.5) * (f.searchOnTarget ? 2 : 18);
        const sweepZ = target.z + Math.cos(f.time * 0.37) * (f.searchOnTarget ? 2 : 12);
        const aim = new THREE.Vector3(sweepX, target.height + 1, sweepZ);
        const nose = new THREE.Vector3();
        lightGroup.getWorldPosition(nose);
        lightGroup.lookAt(aim);
        spotTarget.position.copy(aim);
        pool.position.set(aim.x, aim.y + 0.4, aim.z);
        pool.material.opacity = f.searchOnTarget ? 0.4 : 0.22;
        cone.material.opacity = f.searchOnTarget ? 0.28 : 0.18;
      }
      // winch cable: pays out from the hoist drum
      const len = Math.max(0.5, f.winch);
      const pos = cable.geometry.attributes.position;
      pos.setXYZ(1, 0, -len, 0);
      pos.needsUpdate = true;
      hook.position.set(1.5, -0.8 - len, 0.5);
      hook.visible = f.winch > 0.2;
      cable.visible = f.winch > 0.2;
    },
  };
}
