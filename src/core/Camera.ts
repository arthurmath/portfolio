import * as THREE from 'three';
import type { Vec3 } from '../types';

export const START_POS: Vec3 = [25, 22, 28];
export const ISLAND_CENTER: Vec3 = [0, 0, 0];

export function createCamera(): THREE.PerspectiveCamera {
  const camera = new THREE.PerspectiveCamera(
    40,
    window.innerWidth / window.innerHeight,
    0.1,
    50000,
  );
  camera.position.set(START_POS[0], START_POS[1], START_POS[2]);
  camera.lookAt(ISLAND_CENTER[0], ISLAND_CENTER[1], ISLAND_CENTER[2]);
  return camera;
}
