import * as THREE from 'three';

export const SKY_COLOR = 0x7ec6ff;
export const FOG_NEAR = 40;
export const FOG_FAR = 140;

export function applySky(scene: THREE.Scene): void {
  scene.background = new THREE.Color(SKY_COLOR);
  scene.fog = new THREE.Fog(SKY_COLOR, FOG_NEAR, FOG_FAR);
}
