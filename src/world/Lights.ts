import * as THREE from 'three';

export function createLights(): THREE.Object3D[] {
  // Matching tinyskies DAY_PRESET
  const hemi = new THREE.HemisphereLight(0x80ccdd, 0x66aa44, 1.75);
  hemi.position.set(0, 50, 0);

  const ambient = new THREE.AmbientLight(0xffffff, 1.25);

  const sun = new THREE.DirectionalLight(0xfff0d0, 5.0);
  sun.position.set(-20, 40, 20);
  sun.castShadow = true;
  sun.shadow.mapSize.width = 2048;
  sun.shadow.mapSize.height = 2048;
  sun.shadow.camera.left = -30;
  sun.shadow.camera.right = 30;
  sun.shadow.camera.top = 30;
  sun.shadow.camera.bottom = -30;

  return [hemi, ambient, sun];
}
