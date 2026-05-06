import * as THREE from 'three';

export function createLights(): THREE.Object3D[] {
  const hemi = new THREE.HemisphereLight(0xbfe4ff, 0x335d3a, 0.85);
  hemi.position.set(0, 20, 0);

  const sun = new THREE.DirectionalLight(0xfff4d6, 1.1);
  sun.position.set(15, 22, 10);
  sun.castShadow = false;

  const fill = new THREE.DirectionalLight(0x9bc8ff, 0.25);
  fill.position.set(-12, 8, -10);

  return [hemi, sun, fill];
}
