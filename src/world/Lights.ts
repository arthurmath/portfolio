import * as THREE from 'three';

/**
 * Direction *towards* the sun (normalized). Shared with the water shader so the
 * specular glints on the sea line up with the light that shades the island.
 * A mid-afternoon elevation (~40°) gives readable, fairly long shadows.
 */
export const SUN_DIRECTION = new THREE.Vector3(-25, 30, 20).normalize();
export const SUN_COLOR = new THREE.Color(0xfff1dc);

const SUN_DISTANCE = 60;

export function createLights(): THREE.Object3D[] {
  // Sky dome fill: cool blue from above, warm green-brown bounce from the ground.
  // Kept fairly low so the sun actually models the shapes (no flat ambient wash).
  const hemi = new THREE.HemisphereLight(0xbfdcff, 0x6b7448, 1.5);
  hemi.position.set(0, 50, 0);

  const sun = new THREE.DirectionalLight(SUN_COLOR, 3.8);
  sun.position.copy(SUN_DIRECTION).multiplyScalar(SUN_DISTANCE);
  sun.castShadow = true;

  // The shadow frustum only needs to cover the island (≈ 40 × 40 units).
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -24;
  sun.shadow.camera.right = 24;
  sun.shadow.camera.top = 24;
  sun.shadow.camera.bottom = -24;
  sun.shadow.camera.near = 10;
  sun.shadow.camera.far = 120;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.04;
  sun.shadow.radius = 3;

  return [hemi, sun];
}
