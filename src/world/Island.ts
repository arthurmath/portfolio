import * as THREE from 'three';
import { createNoise3D, terrainNoise } from '../utils/SimplexNoise';

export const ISLAND_SIZE = 40;
export const ISLAND_SEGMENTS = 100;

/** Horizontal extent for grass placement (matches terrain mask radius in `getElevationAt`). */
export const ISLAND_TOP_RADIUS = ISLAND_SIZE * 0.4;
/** Approximate ground height for instanced props near the island center. */
export const ISLAND_TOP_Y = 1.2;

const LAND_COLORS = [
  new THREE.Color(0x3a7d2a),
  new THREE.Color(0x4a8f3f),
  new THREE.Color(0x5a9f4a),
  new THREE.Color(0x5e9a48),
];

const MOUNTAIN_COLOR = new THREE.Color(0x8b4513);
const SNOW_COLOR = new THREE.Color(0xe8e8e0);
const BEACH_COLOR = new THREE.Color(0xd9c080);
const BEACH_WET_COLOR = new THREE.Color(0xb8a060);

/** Elevation below which land is beach/sand instead of grass. Must match GRASS_MIN_ELEV in Grass.ts. */
export const BEACH_HIGH = 0.45;

/**
 * Stylized low-poly island created from a flat plane with noise-based terrain.
 */
export class Island {
  readonly group: THREE.Group;
  readonly mesh: THREE.Mesh;
  private readonly noise: (x: number, y: number, z: number) => number;
  private readonly mountainNoise: (x: number, y: number, z: number) => number;

  constructor(seed: number = 123) {
    this.group = new THREE.Group();
    this.group.name = 'Island';

    this.noise = createNoise3D(seed);
    this.mountainNoise = createNoise3D(seed + 1);

    const geo = new THREE.PlaneGeometry(ISLAND_SIZE, ISLAND_SIZE, ISLAND_SEGMENTS, ISLAND_SEGMENTS);
    geo.rotateX(-Math.PI / 2);

    const posAttr = geo.attributes.position;
    const vertexCount = posAttr.count;
    const colors = new Float32Array(vertexCount * 3);
    const oceanDepth = new Float32Array(vertexCount);

    for (let i = 0; i < vertexCount; i++) {
      const x = posAttr.getX(i);
      const z = posAttr.getZ(i);

      const elevation = this.getElevationAt(x, z);
      const isLand = elevation > 0.1;

      let color: THREE.Color;
      if (isLand) {
        if (elevation > 2.5) {
          color = MOUNTAIN_COLOR.clone().lerp(SNOW_COLOR, (elevation - 2.5) / 1.0);
        } else if (elevation > 1.2) {
          color = LAND_COLORS[3].clone().lerp(MOUNTAIN_COLOR, (elevation - 1.2) / 1.3);
        } else if (elevation > BEACH_HIGH) {
          const t = Math.min(1, (elevation - BEACH_HIGH) / (1.2 - BEACH_HIGH));
          const idx = Math.floor(t * (LAND_COLORS.length - 1));
          const frac = t * (LAND_COLORS.length - 1) - idx;
          color = LAND_COLORS[idx].clone().lerp(LAND_COLORS[Math.min(idx + 1, LAND_COLORS.length - 1)], frac);
        } else {
          // Beach/sand strip near water — wet sand at the shore, dry sand further up
          const t = (elevation - 0.1) / (BEACH_HIGH - 0.1);
          color = BEACH_WET_COLOR.clone().lerp(BEACH_COLOR, t);
        }
        oceanDepth[i] = -1;
      } else {
        color = new THREE.Color(0x2a8ca0);
        oceanDepth[i] = 1.0;
      }

      posAttr.setY(i, elevation);

      colors[i * 3] = color.r;
      colors[i * 3 + 1] = color.g;
      colors[i * 3 + 2] = color.b;
    }

    geo.computeVertexNormals();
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
  }

  public getElevationAt(x: number, z: number): number {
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
}
