import * as THREE from 'three';
import { createNoise3D, terrainNoise } from '../utils/SimplexNoise';

export const ISLAND_SIZE = 40;
export const ISLAND_SEGMENTS = 100;

export const ISLAND_TOP_RADIUS = ISLAND_SIZE * 0.4;
export const ISLAND_TOP_Y = 1.2;

const LAND_COLORS = [
  new THREE.Color(0x5e9a48),
  new THREE.Color(0x5e9a48),
  new THREE.Color(0x5a9f4a),
  new THREE.Color(0x5e9a48),
];

const MOUNTAIN_COLOR = new THREE.Color(0x666666);
const SNOW_COLOR = new THREE.Color(0x555555); //0xe8e8e0
const BEACH_COLOR = new THREE.Color(0xd9c080);
const BEACH_WET_COLOR = new THREE.Color(0xb8a060);

/** Elevation below which land is beach/sand instead of grass. Must match GRASS_MIN_ELEV in Grass.ts. */
export const BEACH_HIGH = 0.4;
const SNOW_HIGH = 5.0;
const MOUNTAIN_HIGH = ISLAND_TOP_Y;

const SEG = ISLAND_SEGMENTS;
const SEG1 = SEG + 1; // 101
const HALF = ISLAND_SIZE / 2; // 20
const STEP = ISLAND_SIZE / SEG; // 0.4

/**
 * Stylized low-poly island with noise-based terrain and an optional sculpt layer.
 *
 * Sculpt layer is stored as a sparse Float32Array of per-vertex height deltas,
 * indexed as: iz * SEG1 + ix  (ix: 0→SEG maps x: -HALF→+HALF, same for z).
 * Call `applyBrush()` to paint, `applySmooth()` to relax, and the geometry
 * updates in-place without rebuilding.
 */
export class Island {
  readonly group: THREE.Group;
  readonly mesh: THREE.Mesh;

  /** Noise-derived heights before sculpting. Read-only from outside. */
  readonly baseHeights: Float32Array;
  /** Per-vertex sculpt deltas — modify directly and call applyHeightsAndColors(). */
  readonly sculptDeltas: Float32Array;

  private readonly noise: (x: number, y: number, z: number) => number;
  private readonly mountainNoise: (x: number, y: number, z: number) => number;

  /**
   * Maps grid coordinate (iz * SEG1 + ix) → geometry vertex index.
   * Needed because PlaneGeometry vertex order is not guaranteed to match grid order.
   */
  private readonly gridToVertex: Int32Array;

  constructor(seed: number = 123, sculptDeltas?: Record<number, number>) {
    this.group = new THREE.Group();
    this.group.name = 'Island';

    this.noise = createNoise3D(seed);
    this.mountainNoise = createNoise3D(seed + 1);

    const vertexCount = SEG1 * SEG1;
    this.baseHeights = new Float32Array(vertexCount);
    this.sculptDeltas = new Float32Array(vertexCount);

    if (sculptDeltas) {
      for (const [key, delta] of Object.entries(sculptDeltas)) {
        const i = Number(key);
        if (i >= 0 && i < vertexCount) this.sculptDeltas[i] = delta;
      }
    }

    const geo = new THREE.PlaneGeometry(ISLAND_SIZE, ISLAND_SIZE, SEG, SEG);
    geo.rotateX(-Math.PI / 2);

    const posAttr = geo.attributes.position as THREE.BufferAttribute;

    // Build grid→vertex lookup and precompute base heights
    this.gridToVertex = new Int32Array(SEG1 * SEG1).fill(-1);
    for (let i = 0; i < vertexCount; i++) {
      const x = posAttr.getX(i);
      const z = posAttr.getZ(i);
      const ix = Math.round((x + HALF) / STEP);
      const iz = Math.round((z + HALF) / STEP);
      if (ix >= 0 && ix <= SEG && iz >= 0 && iz <= SEG) {
        this.gridToVertex[iz * SEG1 + ix] = i;
      }
      this.baseHeights[i] = this.computeBaseElevation(x, z);
    }

    const colors = new Float32Array(vertexCount * 3);
    const oceanDepth = new Float32Array(vertexCount);
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.setAttribute('oceanDepth', new THREE.BufferAttribute(oceanDepth, 1));

    const mat = new THREE.MeshPhongMaterial({
      vertexColors: true,
      flatShading: true,
      shininess: 0,
    });

    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.receiveShadow = true;
    this.mesh.castShadow = true;
    this.group.add(this.mesh);

    this.applyHeightsAndColors();
  }

  // ─── Public API ─────────────────────────────────────────────────────────────

  /** Re-apply all heights + recompute vertex colors and normals. */
  applyHeightsAndColors(): void {
    const geo = this.mesh.geometry;
    const posAttr = geo.attributes.position as THREE.BufferAttribute;
    const colorAttr = geo.attributes.color as THREE.BufferAttribute;
    const depthAttr = geo.attributes.oceanDepth as THREE.BufferAttribute;
    const n = SEG1 * SEG1;

    for (let i = 0; i < n; i++) {
      const elevation = this.baseHeights[i] + this.sculptDeltas[i];
      posAttr.setY(i, elevation);
      const c = this.elevationToColor(elevation);
      colorAttr.setXYZ(i, c.r, c.g, c.b);
      depthAttr.setX(i, elevation > 0.1 ? -1 : 1);
    }

    posAttr.needsUpdate = true;
    colorAttr.needsUpdate = true;
    depthAttr.needsUpdate = true;
    geo.computeVertexNormals();
    geo.computeBoundingSphere();
    geo.computeBoundingBox();
  }

  /**
   * Paint a height delta at (worldX, worldZ) with a smooth falloff brush.
   * delta > 0 raises, delta < 0 lowers.
   */
  applyBrush(worldX: number, worldZ: number, delta: number, radius: number): void {
    const cx = (worldX + HALF) / STEP;
    const cz = (worldZ + HALF) / STEP;
    const rg = radius / STEP;

    const ixMin = Math.max(0, Math.floor(cx - rg));
    const ixMax = Math.min(SEG, Math.ceil(cx + rg));
    const izMin = Math.max(0, Math.floor(cz - rg));
    const izMax = Math.min(SEG, Math.ceil(cz + rg));

    for (let iz = izMin; iz <= izMax; iz++) {
      for (let ix = ixMin; ix <= ixMax; ix++) {
        const vx = ix * STEP - HALF;
        const vz = iz * STEP - HALF;
        const dist = Math.sqrt((vx - worldX) ** 2 + (vz - worldZ) ** 2);
        if (dist > radius) continue;

        const t = 1 - dist / radius;
        const falloff = t * t * (3 - 2 * t); // smoothstep

        const vi = this.gridToVertex[iz * SEG1 + ix];
        if (vi < 0) continue;
        this.sculptDeltas[vi] += delta * falloff;
      }
    }

    this.applyHeightsAndColors();
  }

  /** Relax/smooth the sculpt layer near (worldX, worldZ). */
  applySmooth(worldX: number, worldZ: number, radius: number): void {
    const cx = (worldX + HALF) / STEP;
    const cz = (worldZ + HALF) / STEP;
    const rg = radius / STEP;

    const ixMin = Math.max(0, Math.floor(cx - rg));
    const ixMax = Math.min(SEG, Math.ceil(cx + rg));
    const izMin = Math.max(0, Math.floor(cz - rg));
    const izMax = Math.min(SEG, Math.ceil(cz + rg));

    const DIRS: [number, number][] = [[-1, 0], [1, 0], [0, -1], [0, 1]];

    for (let iz = izMin; iz <= izMax; iz++) {
      for (let ix = ixMin; ix <= ixMax; ix++) {
        const vx = ix * STEP - HALF;
        const vz = iz * STEP - HALF;
        const dist = Math.sqrt((vx - worldX) ** 2 + (vz - worldZ) ** 2);
        if (dist > radius) continue;

        const vi = this.gridToVertex[iz * SEG1 + ix];
        if (vi < 0) continue;

        let sum = 0, count = 0;
        for (const [dix, diz] of DIRS) {
          const nix = ix + dix, niz = iz + diz;
          if (nix < 0 || nix > SEG || niz < 0 || niz > SEG) continue;
          const nvi = this.gridToVertex[niz * SEG1 + nix];
          if (nvi < 0) continue;
          sum += this.sculptDeltas[nvi];
          count++;
        }
        if (count === 0) continue;

        const avg = sum / count;
        const t = 1 - dist / radius;
        const strength = t * t * (3 - 2 * t) * 0.35;
        this.sculptDeltas[vi] += (avg - this.sculptDeltas[vi]) * strength;
      }
    }

    this.applyHeightsAndColors();
  }

  /** Flatten an area to the average height within the radius. */
  applyFlatten(worldX: number, worldZ: number, radius: number): void {
    const cx = (worldX + HALF) / STEP;
    const cz = (worldZ + HALF) / STEP;
    const rg = radius / STEP;

    const ixMin = Math.max(0, Math.floor(cx - rg));
    const ixMax = Math.min(SEG, Math.ceil(cx + rg));
    const izMin = Math.max(0, Math.floor(cz - rg));
    const izMax = Math.min(SEG, Math.ceil(cz + rg));

    // First pass: compute target height (average in radius)
    let sum = 0, count = 0;
    for (let iz = izMin; iz <= izMax; iz++) {
      for (let ix = ixMin; ix <= ixMax; ix++) {
        const vx = ix * STEP - HALF;
        const vz = iz * STEP - HALF;
        if ((vx - worldX) ** 2 + (vz - worldZ) ** 2 > radius * radius) continue;
        const vi = this.gridToVertex[iz * SEG1 + ix];
        if (vi < 0) continue;
        sum += this.baseHeights[vi] + this.sculptDeltas[vi];
        count++;
      }
    }
    if (count === 0) return;
    const target = sum / count;

    // Second pass: move vertices toward target
    for (let iz = izMin; iz <= izMax; iz++) {
      for (let ix = ixMin; ix <= ixMax; ix++) {
        const vx = ix * STEP - HALF;
        const vz = iz * STEP - HALF;
        const dist = Math.sqrt((vx - worldX) ** 2 + (vz - worldZ) ** 2);
        if (dist > radius) continue;
        const vi = this.gridToVertex[iz * SEG1 + ix];
        if (vi < 0) continue;
        const t = 1 - dist / radius;
        const strength = t * t * (3 - 2 * t);
        const current = this.baseHeights[vi] + this.sculptDeltas[vi];
        this.sculptDeltas[vi] += (target - current) * strength;
      }
    }

    this.applyHeightsAndColors();
  }

  /**
   * Sample terrain elevation at any world (x, z), including sculpt layer.
   * Uses bilinear interpolation from the vertex grid.
   */
  getElevationAt(x: number, z: number): number {
    return this.computeBaseElevation(x, z) + this.interpolateSculpt(x, z);
  }

  /** Export only the non-zero sculpt deltas as a sparse record. */
  exportSculptDeltas(threshold = 0.0005): Record<number, number> {
    const out: Record<number, number> = {};
    for (let i = 0; i < this.sculptDeltas.length; i++) {
      if (Math.abs(this.sculptDeltas[i]) > threshold) {
        out[i] = Math.round(this.sculptDeltas[i] * 10000) / 10000;
      }
    }
    return out;
  }

  // ─── Private ────────────────────────────────────────────────────────────────

  private computeBaseElevation(x: number, z: number): number {
    const dist = Math.sqrt(x * x + z * z);
    const maxDist = ISLAND_SIZE * 0.4;
    const mask = Math.max(0, 1 - dist / maxDist);
    const easedMask = Math.pow(mask, 0.5);

    const n = terrainNoise(this.noise, x * 0.1, 0, z * 0.1, 4, 2.0, 0.5, 1.0);
    const mountainMask = Math.max(0, 1 - dist / (maxDist * 0.6));
    const m = terrainNoise(this.mountainNoise, x * 0.2, 0, z * 0.2, 3, 2.0, 0.5, 1.0);
    const mountainHeight = Math.pow(mountainMask, 2.0) * (3.0 + m * 2.0);

    const elevation = (n * 0.5 + 0.5) * easedMask * 1.5 + mountainHeight;
    return elevation > 0.1 ? elevation : -0.1;
  }

  private interpolateSculpt(x: number, z: number): number {
    const fx = (x + HALF) / STEP;
    const fz = (z + HALF) / STEP;

    const ix0 = Math.max(0, Math.min(SEG - 1, Math.floor(fx)));
    const iz0 = Math.max(0, Math.min(SEG - 1, Math.floor(fz)));
    const ix1 = ix0 + 1;
    const iz1 = iz0 + 1;
    const tx = fx - ix0;
    const tz = fz - iz0;

    const d = (gix: number, giz: number): number => {
      const vi = this.gridToVertex[giz * SEG1 + gix];
      return vi >= 0 ? this.sculptDeltas[vi] : 0;
    };

    return (d(ix0, iz0) * (1 - tx) + d(ix1, iz0) * tx) * (1 - tz) +
      (d(ix0, iz1) * (1 - tx) + d(ix1, iz1) * tx) * tz;
  }

  private elevationToColor(elevation: number): THREE.Color {
    // lerp: linear interpolation between two colors
    // if (elevation <= 0.1) return new THREE.Color(0x2a8ca0);

    if (elevation > SNOW_HIGH) {
      return MOUNTAIN_COLOR.clone().lerp(SNOW_COLOR, Math.min(1, (elevation - SNOW_HIGH)));
    }
    if (elevation > MOUNTAIN_HIGH) {
      const t = Math.min(1, (elevation - MOUNTAIN_HIGH) / 0.8);
      return LAND_COLORS[3].clone().lerp(MOUNTAIN_COLOR, t);
    }
    if (elevation > BEACH_HIGH) {
      const t = Math.min(1, (elevation - BEACH_HIGH) / (MOUNTAIN_HIGH - BEACH_HIGH));
      const idx = Math.floor(t * (LAND_COLORS.length - 1));
      const frac = t * (LAND_COLORS.length - 1) - idx;
      return LAND_COLORS[idx].clone().lerp(
        LAND_COLORS[Math.min(idx + 1, LAND_COLORS.length - 1)], frac
      );
    }
    const t = (elevation - 0.1) / (BEACH_HIGH - 0.1);
    return BEACH_WET_COLOR.clone().lerp(BEACH_COLOR, t);
  }
}
