import * as THREE from 'three';

const SKY_STOP_POSITIONS = [
  0.0, 0.12, 0.26, 0.4, 0.52, 0.62, 0.72, 0.78, 0.84, 0.91, 1.0,
] as const;

// const SKY_COLORS = [
//   '#1a4a82',
//   '#1e5c90',
//   '#2a8cb4',
//   '#40c8dc',
//   '#60d8e8',
//   '#80e8f4',
//   '#80e8f4',
//   '#80e8f4',
//   '#f2eca8',
//   '#fff078',
//   '#fff050',
// ] as const;

const SKY_COLORS = [
  '#1a4a82',
  '#1e5c90',
  '#1e5c90',
  '#1e5c90',
  '#60d8e8',
  '#80e8f4',
  '#b8f4f0',
  '#e0f0d0',
  '#f2eca8',
  '#fff078',
  '#fff050',
] as const;

export class Sky {
  readonly mesh: THREE.Mesh;
  readonly texture: THREE.CanvasTexture;

  constructor() {
    const S = 1024;
    const canvas = document.createElement('canvas');
    canvas.width = S;
    canvas.height = S;
    const ctx = canvas.getContext('2d')!;

    const gradient = ctx.createLinearGradient(0, 0, 0, S);
    for (let i = 0; i < SKY_STOP_POSITIONS.length; i++) {
      gradient.addColorStop(SKY_STOP_POSITIONS[i], SKY_COLORS[i]);
    }

    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, S, S);

    this.texture = new THREE.CanvasTexture(canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;

    const geo = new THREE.SphereGeometry(400, 32, 32);
    const mat = new THREE.MeshBasicMaterial({
      map: this.texture,
      side: THREE.BackSide,
      fog: false,
    });

    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.name = 'Skydome';

    this.mesh.rotation.x = Math.PI;
    this.mesh.rotation.z = Math.PI;
  }
}
