import * as THREE from 'three';

export function createLights(): THREE.Object3D[] {
  // Sky blue at top, warm green-ground bounce
  const hemi = new THREE.HemisphereLight(0xc8e8ff, 0x4a8030, 1.0);
  hemi.position.set(0, 20, 0);

  // Warm golden sun from the upper-left, matching sky shader sun direction
  const sun = new THREE.DirectionalLight(0xffe09a, 1.6);
  sun.position.set(-16, 22, 8);
  sun.castShadow = false;

  // Cool blue-teal fill from the opposite side for depth
  const fill = new THREE.DirectionalLight(0x7ac8e8, 0.35);
  fill.position.set(14, 6, -12);

  return [hemi, sun, fill];
}
