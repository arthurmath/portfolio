import * as THREE from 'three';
import type { Vec3 } from '../types';

/**
 * Default look-at point on the island center.
 * Used once at startup to compute the fixed orientation.
 */
export const ISLAND_CENTER: Vec3 = [0, 0, 0];

/** Default camera "home" position — a 3/4 view above the island. */
export const HOME_POS: Vec3 = [25, 22, 28];

export function createCamera(): THREE.PerspectiveCamera {
  const camera = new THREE.PerspectiveCamera(
    40,
    window.innerWidth / window.innerHeight,
    0.1,
    50000,
  );
  camera.position.set(HOME_POS[0], HOME_POS[1], HOME_POS[2]);
  camera.lookAt(ISLAND_CENTER[0], ISLAND_CENTER[1], ISLAND_CENTER[2]);
  return camera;
}
