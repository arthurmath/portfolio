import * as THREE from 'three';

/** Normalized positions (0–1) for the vertical sky gradient, bottom → top on canvas before sphere mapping. */
export const SKY_STOP_POSITIONS = [
  0.0, 0.12, 0.26, 0.4, 0.52, 0.62, 0.72, 0.78, 0.84, 0.91, 1.0,
] as const;

// export const DEFAULT_SKY_COLORS = [
//   '#1a4a82',
//   '#1e5c90',
//   '#2a8cb4',
//   '#40c8dc',
//   '#60d8e8',
//   '#80e8f4',
//   '#b8f4f0',
//   '#e0f0d0',
//   '#f2eca8',
//   '#fff078',
//   '#fff050',
// ] as const;

export const DEFAULT_SKY_COLORS = [
  '#1a4a82',
  '#1e5c90',
  '#2a8cb4',
  '#40c8dc',
  '#60d8e8',
  '#80e8f4',
  '#80e8f4',
  '#80e8f4',
  '#f2eca8',
  '#fff078',
  '#fff050',
] as const;

export class Sky {
  readonly mesh: THREE.Mesh;
  readonly texture: THREE.CanvasTexture;
  /** Mutable hex strings, parallel to `SKY_STOP_POSITIONS`. */
  colors: string[];

  private readonly ctx: CanvasRenderingContext2D;
  private readonly S = 1024;

  constructor(initialColors?: readonly string[]) {
    this.colors = initialColors
      ? [...initialColors]
      : [...DEFAULT_SKY_COLORS];

    const canvas = document.createElement('canvas');
    canvas.width = this.S;
    canvas.height = this.S;
    this.ctx = canvas.getContext('2d')!;

    this.texture = new THREE.CanvasTexture(canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;

    this.redrawTexture();

    const geo = new THREE.SphereGeometry(400, 32, 32);
    const mat = new THREE.MeshBasicMaterial({
      map: this.texture,
      side: THREE.BackSide,
      fog: false,
    });

    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.name = 'Skydome';

    this.mesh.rotation.x = Math.PI;
    this.mesh.rotation.z = (3 * Math.PI) / 2;
  }

  setColorAt(index: number, hex: string): void {
    if (index < 0 || index >= SKY_STOP_POSITIONS.length) return;
    this.colors[index] = hex;
    this.redrawTexture();
  }

  resetColors(): void {
    this.colors = [...DEFAULT_SKY_COLORS];
    this.redrawTexture();
  }

  private redrawTexture(): void {
    const { ctx, S } = this;
    const gradient = ctx.createLinearGradient(0, 0, 0, S);

    for (let i = 0; i < SKY_STOP_POSITIONS.length; i++) {
      gradient.addColorStop(SKY_STOP_POSITIONS[i], this.colors[i]);
    }

    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, S, S);
    this.texture.needsUpdate = true;
  }
}
