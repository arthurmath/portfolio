import * as THREE from 'three';
import { createNoise3D, terrainNoise } from '../utils/SimplexNoise';
import { erode } from '../utils/HydraulicErosion';
import { createDetailTexture } from '../utils/DetailTexture';

export const ISLAND_SIZE = 40;
export const ISLAND_SEGMENTS = 100;

export const ISLAND_TOP_RADIUS = ISLAND_SIZE * 0.4;
export const ISLAND_TOP_Y = 1.2;

// Natural, slightly desaturated palette (sRGB hex → converted to linear by THREE.Color).
const SAND_DRY = new THREE.Color(0xdcc79b);
const SAND_WET = new THREE.Color(0x9c8659);
const GRASS_LUSH = new THREE.Color(0x4a7a2c);
const GRASS_DRY = new THREE.Color(0x6f7a38);
const DIRT = new THREE.Color(0x6e5a40);
const FOREST = new THREE.Color(0x3d5a28);
const FOREST_DARK = new THREE.Color(0x2e4520);
const ROCK = new THREE.Color(0x8a8070);
const ROCK_DARK = new THREE.Color(0x4f4a44);

/** Elevation below which land is beach/sand instead of grass. Must match GRASS_MIN_ELEV in Grass.ts. */
export const BEACH_HIGH = 0.4;
const SNOW_HIGH = 5.0;
const MOUNTAIN_HIGH = ISLAND_TOP_Y;

const SEG = ISLAND_SEGMENTS;
const SEG1 = SEG + 1; // 101
const HALF = ISLAND_SIZE / 2; // 20
const STEP = ISLAND_SIZE / SEG; // 0.4

/**
 * Resolution of the *rendered* mesh. The 100×100 grid above stays the editable
 * control grid (sculpt data is indexed on it); the render mesh is a denser,
 * bicubic-smoothed version of it with ridged noise + simulated hydraulic
 * erosion on the mountains.
 */
const RSEG = 320;
const RSEG1 = RSEG + 1;
const RSTEP = ISLAND_SIZE / RSEG;

/** Height (world units) of the ridged erosion detail on top of the mountains. */
const DETAIL_AMPLITUDE = 1.6;

/**
 * Island with noise-based terrain and an optional sculpt layer.
 *
 * Control grid: sparse per-vertex height deltas on a (SEG+1)² grid, indexed
 * iz * SEG1 + ix (ix: 0→SEG maps x: -HALF→+HALF, same for z). Call
 * `applyBrush()` / `applySmooth()` / `applyFlatten()` to sculpt it.
 *
 * Render mesh: (RSEG+1)² vertices, heights = bicubic interpolation of the
 * control grid + ridged-noise detail weighted towards high ground + a
 * hydraulic-erosion offset simulated once at construction (kept as a fixed
 * layer, so sculpting in the editor stays interactive).
 *
 * Pixel-level detail (rock cracks, volcanic strata, forest canopy, sand grain)
 * is added in the fragment shader from a tiling texture, projected on 3 axes.
 */
export class Island {
  readonly group: THREE.Group;
  readonly mesh: THREE.Mesh;

  /** Noise-derived control-grid heights before sculpting. Read-only from outside. */
  readonly baseHeights: Float32Array;
  /** Per-control-vertex sculpt deltas — modify directly and call applyHeightsAndColors(). */
  readonly sculptDeltas: Float32Array;

  private readonly noise: (x: number, y: number, z: number) => number;
  private readonly mountainNoise: (x: number, y: number, z: number) => number;
  private readonly detailNoise: (x: number, y: number, z: number) => number;

  /** baseHeights + sculptDeltas, refreshed by applyHeightsAndColors(). */
  private readonly heights: Float32Array;
  /** Per render vertex, static: ridged erosion value (0..1) and colour variation (-1..1). */
  private readonly ridge: Float32Array;
  private readonly variation: Float32Array;
  /** Per render vertex, static: height change from hydraulic erosion, and water flow (0..1). */
  private readonly erosion: Float32Array;
  private readonly flow: Float32Array;
  /** Scratch output of elevationToColor: rock, forest, sand amounts. */
  private readonly surface = new Float32Array(3);

  constructor(seed: number = 123, sculptDeltas?: Record<number, number>) {
    this.group = new THREE.Group();
    this.group.name = 'Island';

    this.noise = createNoise3D(seed);
    this.mountainNoise = createNoise3D(seed + 1);
    this.detailNoise = createNoise3D(seed + 2);

    const count = SEG1 * SEG1;
    this.baseHeights = new Float32Array(count);
    this.sculptDeltas = new Float32Array(count);
    this.heights = new Float32Array(count);

    for (let iz = 0; iz <= SEG; iz++) {
      for (let ix = 0; ix <= SEG; ix++) {
        this.baseHeights[iz * SEG1 + ix] = this.computeBaseElevation(ix * STEP - HALF, iz * STEP - HALF);
      }
    }

    if (sculptDeltas) {
      for (const [key, delta] of Object.entries(sculptDeltas)) {
        const i = Number(key);
        if (i >= 0 && i < count) this.sculptDeltas[i] = delta;
      }
    }

    // PlaneGeometry rotated flat lays vertices out row by row: j = rz * RSEG1 + rx,
    // x = -HALF + rx * RSTEP, z = -HALF + rz * RSTEP.
    const geo = new THREE.PlaneGeometry(ISLAND_SIZE, ISLAND_SIZE, RSEG, RSEG);
    geo.rotateX(-Math.PI / 2);
    const rCount = RSEG1 * RSEG1;
    geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(rCount * 3), 3));
    // x = rock, y = mountain forest, z = sand — drives the detail shader.
    geo.setAttribute('aSurface', new THREE.BufferAttribute(new Float32Array(rCount * 3), 3));

    this.ridge = new Float32Array(rCount);
    this.variation = new Float32Array(rCount);
    for (let rz = 0; rz <= RSEG; rz++) {
      for (let rx = 0; rx <= RSEG; rx++) {
        const j = rz * RSEG1 + rx;
        const x = rx * RSTEP - HALF;
        const z = rz * RSTEP - HALF;
        this.ridge[j] = this.ridgedNoise(x, z);
        this.variation[j] =
          this.noise(x * 0.35, 11.3, z * 0.35) * 0.7 + this.detailNoise(x * 1.6, 5.1, z * 1.6) * 0.3;
      }
    }

    this.erosion = new Float32Array(rCount);
    this.flow = new Float32Array(rCount);
    this.simulateErosion();

    const mat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.95,
      metalness: 0,
    });
    Island.addSurfaceDetail(mat);

    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.receiveShadow = true;
    this.mesh.castShadow = true;
    this.group.add(this.mesh);

    this.applyHeightsAndColors();
  }

  // ─── Public API ─────────────────────────────────────────────────────────────

  /** Re-apply all heights + recompute vertex colors and normals. */
  applyHeightsAndColors(): void {
    for (let i = 0; i < this.heights.length; i++) {
      this.heights[i] = this.baseHeights[i] + this.sculptDeltas[i];
    }

    const geo = this.mesh.geometry;
    const posAttr = geo.attributes.position as THREE.BufferAttribute;
    const colorAttr = geo.attributes.color as THREE.BufferAttribute;

    for (let rz = 0; rz <= RSEG; rz++) {
      for (let rx = 0; rx <= RSEG; rx++) {
        const j = rz * RSEG1 + rx;
        const coarse = this.sampleCoarse(rx * RSTEP - HALF, rz * RSTEP - HALF);
        posAttr.setY(j, roundSummit(coarse + this.detailHeight(coarse, this.ridge[j]) + this.erosion[j]));
      }
    }
    geo.computeVertexNormals();

    // Colours depend on altitude *and* slope: steep faces expose earth/rock,
    // flat ground keeps vegetation, crevices of the erosion detail get darker.
    const normalAttr = geo.attributes.normal as THREE.BufferAttribute;
    const surfaceAttr = geo.attributes.aSurface as THREE.BufferAttribute;
    const c = new THREE.Color();
    const sf = this.surface;
    for (let j = 0; j < posAttr.count; j++) {
      const elevation = posAttr.getY(j);
      const slope = 1 - normalAttr.getY(j);
      this.elevationToColor(elevation, slope, this.variation[j], this.ridge[j], this.flow[j], this.erosion[j], c);
      if (elevation > MOUNTAIN_HIGH) {
        // Fake ambient occlusion: gullies and the troughs of the ridged noise are darker.
        const m = THREE.MathUtils.smoothstep(elevation, MOUNTAIN_HIGH, MOUNTAIN_HIGH + 1.5);
        c.multiplyScalar(1 - m * ((1 - this.ridge[j]) * 0.3 + this.flow[j] * 0.3));
      }
      colorAttr.setXYZ(j, c.r, c.g, c.b);
      surfaceAttr.setXYZ(j, sf[0], sf[1], sf[2]);
    }

    posAttr.needsUpdate = true;
    colorAttr.needsUpdate = true;
    surfaceAttr.needsUpdate = true;
    normalAttr.needsUpdate = true;
    geo.computeBoundingSphere();
    geo.computeBoundingBox();
  }

  /**
   * Paint a height delta at (worldX, worldZ) with a smooth falloff brush.
   * delta > 0 raises, delta < 0 lowers.
   */
  applyBrush(worldX: number, worldZ: number, delta: number, radius: number): void {
    this.forEachInRadius(worldX, worldZ, radius, (i, dist) => {
      const t = 1 - dist / radius;
      this.sculptDeltas[i] += delta * t * t * (3 - 2 * t);
    });
    this.applyHeightsAndColors();
  }

  /** Relax/smooth the sculpt layer near (worldX, worldZ). */
  applySmooth(worldX: number, worldZ: number, radius: number): void {
    const DIRS: [number, number][] = [[-1, 0], [1, 0], [0, -1], [0, 1]];
    this.forEachInRadius(worldX, worldZ, radius, (i, dist, ix, iz) => {
      let sum = 0, count = 0;
      for (const [dix, diz] of DIRS) {
        const nix = ix + dix, niz = iz + diz;
        if (nix < 0 || nix > SEG || niz < 0 || niz > SEG) continue;
        sum += this.sculptDeltas[niz * SEG1 + nix];
        count++;
      }
      if (count === 0) return;
      const t = 1 - dist / radius;
      const strength = t * t * (3 - 2 * t) * 0.35;
      this.sculptDeltas[i] += (sum / count - this.sculptDeltas[i]) * strength;
    });
    this.applyHeightsAndColors();
  }

  /** Flatten an area to the average height within the radius. */
  applyFlatten(worldX: number, worldZ: number, radius: number): void {
    let sum = 0, count = 0;
    this.forEachInRadius(worldX, worldZ, radius, (i) => {
      sum += this.baseHeights[i] + this.sculptDeltas[i];
      count++;
    });
    if (count === 0) return;
    const target = sum / count;

    this.forEachInRadius(worldX, worldZ, radius, (i, dist) => {
      const t = 1 - dist / radius;
      const current = this.baseHeights[i] + this.sculptDeltas[i];
      this.sculptDeltas[i] += (target - current) * t * t * (3 - 2 * t);
    });
    this.applyHeightsAndColors();
  }

  /** Terrain elevation at any world (x, z): bilinear sample of the rendered mesh. */
  getElevationAt(x: number, z: number): number {
    const posAttr = this.mesh.geometry.attributes.position as THREE.BufferAttribute;
    const fx = THREE.MathUtils.clamp((x + HALF) / RSTEP, 0, RSEG);
    const fz = THREE.MathUtils.clamp((z + HALF) / RSTEP, 0, RSEG);
    const ix = Math.min(RSEG - 1, Math.floor(fx));
    const iz = Math.min(RSEG - 1, Math.floor(fz));
    const tx = fx - ix, tz = fz - iz;
    const j = iz * RSEG1 + ix;
    return (posAttr.getY(j) * (1 - tx) + posAttr.getY(j + 1) * tx) * (1 - tz) +
      (posAttr.getY(j + RSEG1) * (1 - tx) + posAttr.getY(j + RSEG1 + 1) * tx) * tz;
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

  /**
   * Signed distance (world units) from every point of the sea to the nearest
   * shoreline: > 0 over water, < 0 over land, clamped to ±maxDistance.
   * Used by the water shader for depth colour (lagoon → open sea) and foam.
   */
  createShoreDistanceTexture(extent = 56, resolution = 256, maxDistance = 14): THREE.DataTexture {
    const res = resolution;
    const cell = extent / res;
    const isLand = new Uint8Array(res * res);
    for (let iz = 0; iz < res; iz++) {
      for (let ix = 0; ix < res; ix++) {
        const x = -extent / 2 + (ix + 0.5) * cell;
        const z = -extent / 2 + (iz + 0.5) * cell;
        isLand[iz * res + ix] = this.sampleCoarse(x, z) > 0.02 ? 1 : 0;
      }
    }

    const toLand = Island.chamferDistance(isLand, res, 1);
    const toWater = Island.chamferDistance(isLand, res, 0);

    const data = new Uint16Array(res * res);
    for (let i = 0; i < res * res; i++) {
      const d = isLand[i] ? -toWater[i] * cell : toLand[i] * cell;
      data[i] = THREE.DataUtils.toHalfFloat(THREE.MathUtils.clamp(d, -maxDistance, maxDistance));
    }

    const tex = new THREE.DataTexture(data, res, res, THREE.RedFormat, THREE.HalfFloatType);
    tex.minFilter = THREE.LinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.needsUpdate = true;
    return tex;
  }

  // ─── Private ────────────────────────────────────────────────────────────────

  private forEachInRadius(
    worldX: number, worldZ: number, radius: number,
    fn: (i: number, dist: number, ix: number, iz: number) => void,
  ): void {
    const cx = (worldX + HALF) / STEP;
    const cz = (worldZ + HALF) / STEP;
    const rg = radius / STEP;
    const ixMin = Math.max(0, Math.floor(cx - rg));
    const ixMax = Math.min(SEG, Math.ceil(cx + rg));
    const izMin = Math.max(0, Math.floor(cz - rg));
    const izMax = Math.min(SEG, Math.ceil(cz + rg));

    for (let iz = izMin; iz <= izMax; iz++) {
      for (let ix = ixMin; ix <= ixMax; ix++) {
        const dist = Math.hypot(ix * STEP - HALF - worldX, iz * STEP - HALF - worldZ);
        if (dist <= radius) fn(iz * SEG1 + ix, dist, ix, iz);
      }
    }
  }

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

  /** Catmull-Rom bicubic interpolation of the control grid (smooth, no facets). */
  private sampleCoarse(x: number, z: number): number {
    const fx = THREE.MathUtils.clamp((x + HALF) / STEP, 0, SEG);
    const fz = THREE.MathUtils.clamp((z + HALF) / STEP, 0, SEG);
    const ix = Math.min(SEG - 1, Math.floor(fx));
    const iz = Math.min(SEG - 1, Math.floor(fz));
    const tx = fx - ix;
    const tz = fz - iz;

    const h = this.heights;
    const row = (gz: number): number => {
      const r = Math.max(0, Math.min(SEG, gz)) * SEG1;
      const p0 = h[r + Math.max(0, ix - 1)];
      const p1 = h[r + ix];
      const p2 = h[r + ix + 1];
      const p3 = h[r + Math.min(SEG, ix + 2)];
      return catmullRom(p0, p1, p2, p3, tx);
    };
    return catmullRom(row(iz - 1), row(iz), row(iz + 1), row(iz + 2), tz);
  }

  /** Ridged multifractal with domain warping (less regular ridges), 0..1. */
  private ridgedNoise(x: number, z: number): number {
    const wx = x + this.noise(x * 0.12, 21.7, z * 0.12) * 2.2;
    const wz = z + this.noise(x * 0.12, 37.1, z * 0.12) * 2.2;
    x = wx;
    z = wz;
    let sum = 0;
    let amp = 0.5;
    let freq = 0.28;
    let weight = 1;
    let norm = 0;
    for (let o = 0; o < 5; o++) {
      // sqrt(n² + ε) instead of |n| rounds the crests (no knife-edge spikes).
      const raw = this.detailNoise(x * freq, 3.7 + o * 1.3, z * freq);
      let n = 1 - Math.sqrt(raw * raw + 0.006);
      n *= n;
      n *= weight;
      weight = THREE.MathUtils.clamp(n * 1.6, 0, 1);
      sum += n * amp;
      norm += amp;
      amp *= 0.5;
      freq *= 2.1;
    }
    return sum / norm;
  }

  /** Erosion detail only applies to high ground; beaches and lawns stay smooth. */
  private detailWeight(coarseHeight: number): number {
    const smooth = THREE.MathUtils.smoothstep;
    // Strongest on the flanks, fading towards the summits so peaks stay rounded.
    return smooth(coarseHeight, MOUNTAIN_HIGH + 0.2, MOUNTAIN_HIGH + 1.8) * (1 - 0.35 * smooth(coarseHeight, 3.5, 6));
  }

  private detailHeight(coarseHeight: number, ridge: number): number {
    return (ridge - 0.45) * DETAIL_AMPLITUDE * this.detailWeight(coarseHeight);
  }

  /**
   * Runs droplet erosion once on the initial render heights and stores the
   * resulting height offset (masked to high ground, so beaches, lawns and the
   * shoreline are untouched) plus a normalized water-flow map.
   */
  private simulateErosion(): void {
    for (let i = 0; i < this.heights.length; i++) this.heights[i] = this.baseHeights[i] + this.sculptDeltas[i];

    const n = RSEG1 * RSEG1;
    const pre = new Float32Array(n);
    const spawn: number[] = [];
    for (let rz = 0; rz <= RSEG; rz++) {
      for (let rx = 0; rx <= RSEG; rx++) {
        const j = rz * RSEG1 + rx;
        const coarse = this.sampleCoarse(rx * RSTEP - HALF, rz * RSTEP - HALF);
        pre[j] = roundSummit(coarse + this.detailHeight(coarse, this.ridge[j]));
        if (pre[j] > MOUNTAIN_HIGH + 0.3) spawn.push(j);
      }
    }

    // The simulation is tuned for heights ~0..1 on a unit grid.
    const SCALE = 7;
    const OFFSET = 0.2;
    const map = new Float32Array(n);
    for (let j = 0; j < n; j++) map[j] = (pre[j] + OFFSET) / SCALE;

    const flow = erode(map, RSEG1, {
      droplets: Math.min(60000, spawn.length * 2),
      spawnCells: spawn,
      seed: 4242,
    });

    const smooth = THREE.MathUtils.smoothstep;
    const raw = new Float32Array(n);
    for (let j = 0; j < n; j++) raw[j] = map[j] * SCALE - OFFSET - pre[j];
    const delta = blur3(raw, RSEG1);
    const f = blur3(flow, RSEG1);
    const fNorm = Math.log(1 + 25);
    for (let j = 0; j < n; j++) {
      const mask = smooth(pre[j], 0.9, 1.8);
      this.erosion[j] = delta[j] * mask;
      this.flow[j] = Math.min(1, Math.log(1 + f[j]) / fNorm) * mask;
    }
  }

  /**
   * Adds triplanar surface detail to the terrain material: normal perturbation
   * and albedo variation from a tiling texture (two scales), driven per vertex
   * by `aSurface` (rock → cracks + volcanic strata, forest → lumpy canopy,
   * sand → fine grain). ~6 texture fetches per terrain pixel.
   */
  private static addSurfaceDetail(mat: THREE.MeshStandardMaterial): void {
    const detailMap = createDetailTexture();
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uDetailMap = { value: detailMap };

      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>
          attribute vec3 aSurface;
          varying vec3 vSurface;
          varying vec3 vDPos;
          varying vec3 vDNrm;`)
        .replace('#include <project_vertex>', `#include <project_vertex>
          vSurface = aSurface;
          vDPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
          vDNrm = normalize(mat3(modelMatrix) * objectNormal);`);

      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>
          uniform sampler2D uDetailMap;
          varying vec3 vSurface;
          varying vec3 vDPos;
          varying vec3 vDNrm;

          // Triplanar sample: blended texel t and world-space slope g.
          void triDetail(vec3 p, vec3 w, float s, out vec4 t, out vec3 g) {
            vec4 a = texture2D(uDetailMap, p.zy * s);
            vec4 b = texture2D(uDetailMap, p.xz * s);
            vec4 c = texture2D(uDetailMap, p.xy * s);
            t = a * w.x + b * w.y + c * w.z;
            vec2 sa = a.rg * 2.0 - 1.0;
            vec2 sb = b.rg * 2.0 - 1.0;
            vec2 sc = c.rg * 2.0 - 1.0;
            g = w.x * vec3(0.0, sa.y, sa.x) + w.y * vec3(sb.x, 0.0, sb.y) + w.z * vec3(sc.x, sc.y, 0.0);
          }`)
        .replace('#include <color_fragment>', `#include <color_fragment>
          vec3 dN = normalize(vDNrm);
          vec3 tw = pow(abs(dN), vec3(4.0));
          tw /= (tw.x + tw.y + tw.z);
          float nearFade = 1.0 - smoothstep(25.0, 70.0, length(vDPos - cameraPosition));

          vec4 dFine; vec3 gFine;
          triDetail(vDPos, tw, 0.9, dFine, gFine);
          vec4 dMed; vec3 gMed;
          triDetail(vDPos, tw, 0.22, dMed, gMed);

          float rockAmt = vSurface.x;
          float forestAmt = vSurface.y;
          float sandAmt = vSurface.z;

          // Rock: roughly horizontal lava-flow strata, cavities and cracks.
          float strata = sin(vDPos.y * 11.0 + dMed.b * 6.0) * 0.5 + 0.5;
          float rockShade = mix(0.72, 1.15, dFine.b) * mix(0.88, 1.08, strata)
            * (1.0 - dFine.a * 0.5 * nearFade);
          // Forest: lumpy tree crowns with dark gaps between them.
          float canopy = mix(0.6, 1.2, smoothstep(0.3, 0.75, dMed.b)) * mix(0.85, 1.1, dFine.b);
          float sandShade = mix(0.92, 1.05, dFine.b);

          diffuseColor.rgb *= mix(1.0, rockShade, rockAmt)
            * mix(1.0, canopy, forestAmt)
            * mix(1.0, sandShade, sandAmt);

          vec3 detailGrad = gFine * (rockAmt * 0.55 + sandAmt * 0.12 + 0.06) * nearFade
            + gMed * (rockAmt * 0.35 + forestAmt * 0.7);`)
        .replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>
          normal = normalize((viewMatrix * vec4(normalize(dN - detailGrad), 0.0)).xyz);`);
    };
  }

  private elevationToColor(
    elevation: number, slope: number, variation: number, ridge: number,
    flow: number, erosion: number, out: THREE.Color,
  ): THREE.Color {
    const smooth = THREE.MathUtils.smoothstep;
    const v = variation * 0.5 + 0.5; // 0..1
    const sf = this.surface;
    sf[0] = 0; sf[1] = 0; sf[2] = 0;

    // Beach: wet, darker sand at the waterline drying out further up.
    if (elevation <= BEACH_HIGH) {
      const t = smooth(elevation, 0.05, BEACH_HIGH);
      sf[2] = 1;
      return out.copy(SAND_WET).lerp(SAND_DRY, t);
    }

    // Grass ground (mostly hidden by grass blades, but visible between them).
    const grass = out.copy(GRASS_LUSH).lerp(GRASS_DRY, v * 0.6);
    // Soft sand→grass transition instead of a hard contour line.
    grass.lerp(SAND_DRY, 1 - smooth(elevation, BEACH_HIGH, BEACH_HIGH + 0.15));

    if (elevation <= MOUNTAIN_HIGH) {
      // Steep banks show bare earth.
      return grass.lerp(DIRT, smooth(slope, 0.3, 0.6));
    }

    // Mountains (tropical volcanic peaks): dense vegetation clings to anything
    // that isn't too steep; bare rock shows on cliffs, ridges and the summits.
    const rock = new THREE.Color().copy(ROCK).lerp(ROCK_DARK, v * 0.8);
    rock.lerp(ROCK_DARK, smooth(elevation, SNOW_HIGH, SNOW_HIGH + 1.5) * 0.6);

    const altitude = smooth(elevation, MOUNTAIN_HIGH, MOUNTAIN_HIGH + 1.0);
    const forest = new THREE.Color().copy(FOREST).lerp(FOREST_DARK, v);
    const vegetation = grass.lerp(forest, altitude);

    // Erosion: rain strips the crests bare while soil and plants collect in the
    // gullies (high flow) and on the debris fans (deposited sediment).
    const cliff = smooth(slope, 0.5 + v * 0.15, 0.75 + v * 0.1);
    const crest = smooth(ridge, 0.45, 0.75);
    const summit = smooth(elevation, SNOW_HIGH - 1.4, SNOW_HIGH + 0.4);
    const soil = flow * 0.5 + Math.max(0, erosion) * 3;
    const rockiness = THREE.MathUtils.clamp(cliff * 0.8 + crest * 0.55 + summit * 0.6 - 0.15 - soil, 0, 1);

    sf[0] = rockiness * altitude;
    sf[1] = (1 - rockiness) * altitude;
    return out.copy(vegetation).lerp(rock, rockiness * altitude);
  }

  /** Two-pass 8-neighbour chamfer distance (in cells) to the nearest cell whose mask equals `target`. */
  private static chamferDistance(mask: Uint8Array, res: number, target: number): Float32Array {
    const INF = 1e6;
    const D = Math.SQRT2;
    const d = new Float32Array(res * res);
    for (let i = 0; i < d.length; i++) d[i] = mask[i] === target ? 0 : INF;

    for (let z = 0; z < res; z++) {
      for (let x = 0; x < res; x++) {
        const i = z * res + x;
        if (x > 0) d[i] = Math.min(d[i], d[i - 1] + 1);
        if (z > 0) {
          d[i] = Math.min(d[i], d[i - res] + 1);
          if (x > 0) d[i] = Math.min(d[i], d[i - res - 1] + D);
          if (x < res - 1) d[i] = Math.min(d[i], d[i - res + 1] + D);
        }
      }
    }
    for (let z = res - 1; z >= 0; z--) {
      for (let x = res - 1; x >= 0; x--) {
        const i = z * res + x;
        if (x < res - 1) d[i] = Math.min(d[i], d[i + 1] + 1);
        if (z < res - 1) {
          d[i] = Math.min(d[i], d[i + res] + 1);
          if (x < res - 1) d[i] = Math.min(d[i], d[i + res + 1] + D);
          if (x > 0) d[i] = Math.min(d[i], d[i + res - 1] + D);
        }
      }
    }
    return d;
  }
}

function catmullRom(p0: number, p1: number, p2: number, p3: number, t: number): number {
  const t2 = t * t;
  return 0.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t2 * t);
}

/** 3×3 box blur (edges clamped). */
function blur3(src: Float32Array, size: number): Float32Array {
  const out = new Float32Array(src.length);
  for (let z = 0; z < size; z++) {
    for (let x = 0; x < size; x++) {
      let sum = 0;
      for (let dz = -1; dz <= 1; dz++) {
        const zz = Math.min(size - 1, Math.max(0, z + dz)) * size;
        for (let dx = -1; dx <= 1; dx++) sum += src[zz + Math.min(size - 1, Math.max(0, x + dx))];
      }
      out[z * size + x] = sum / 9;
    }
  }
  return out;
}

/**
 * Soft knee above SUMMIT_KNEE: heights keep rising but ever more slowly, which
 * blunts needle-like peaks into rounded summits (continuous slope at the knee).
 */
const SUMMIT_KNEE = 4.8;
function roundSummit(h: number): number {
  if (h <= SUMMIT_KNEE) return h;
  const e = h - SUMMIT_KNEE;
  return SUMMIT_KNEE + e / (1 + e * 0.3);
}
