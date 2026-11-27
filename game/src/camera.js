// camera.js — three cameras, one job each, and none of them fights the pilot.
// chase: close behind and above the helicopter, the aircraft big in frame.
// cockpit: at the nose, over the lit panel, the rooftop lights ahead.
// tower: a fixed wide shot from St Mary's Hospital, for the title screen.
import * as THREE from 'three';
import { destPad } from './missions.js';

export function createCameraRig(scene) {
  const camera = new THREE.PerspectiveCamera(62, 1280 / 993, 0.1, 6000);
  scene.add(camera);
  return {
    camera,
    update(s, dt) {
      const f = s.flight;
      const fh = Math.sin(f.heading), fz = -Math.cos(f.heading);
      const rh = Math.cos(f.heading), rz = Math.sin(f.heading);
      if (s.ui.camera === 'cockpit') {
        // nose-mounted: 4.5 m ahead of the centre, forward of the opaque
        // windshield glass box — the rooftops, the pad lights and the
        // searchlight pool fill the lower frame, the city the top; the
        // canopy struts + panel frame it as a cockpit.
        camera.position.set(f.x + fh * 4.5, f.y + 1.8, f.z + fz * 4.5);
        camera.lookAt(f.x + fh * 80, f.y - 8 + f.pitch * 30, f.z + fz * 80);
      } else if (s.ui.camera === 'tower') {
        const st = destPad(s);
        camera.position.set(st.x + 34, st.height + 16, st.z + 70);
        camera.lookAt(f.x, f.y + 2, f.z);
      } else {
        // chase: 26 m behind, 7 m above, 8 m to the starboard side — a 3/4
        // rear view, so the flank + livery read and the rooftop stays ahead.
        // The helicopter fills a third of the frame (14 m was so close the
        // rotor disc read as a flat grey slab); the tail fin never blocks
        // the centre of the picture.
        const back = 26, up = 7, side = 8;
        camera.position.set(f.x - fh * back + rh * side, f.y + up, f.z - fz * back + rz * side);
        camera.lookAt(f.x + fh * 30, f.y + 0.5, f.z + fz * 30);
      }
      camera.updateProjectionMatrix();
    },
    // Project a world point into the 1280x993 frame: used by the checks to
    // prove the pad and the hospital are geometrically in frame on the cover.
    inFrame(x, y, z) {
      const v = new THREE.Vector3(x, y, z).project(camera);
      const px = (v.x * 0.5 + 0.5) * 1280;
      const py = (-v.y * 0.5 + 0.5) * 993;
      return { visible: v.z < 1 && px >= 0 && px <= 1280 && py >= 0 && py <= 993, x: Math.round(px), y: Math.round(py) };
    },
  };
}
