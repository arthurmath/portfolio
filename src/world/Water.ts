import * as THREE from 'three';
import type { Updatable } from '../types';
import { SUN_COLOR, SUN_DIRECTION } from './Lights';
import waterVertexShader from './shaders/water.vert?raw';
import waterFragmentShader from './shaders/water.frag?raw';

// The shader samples noise in world space, so the smallest noise wavelength
// (~1 world unit at uWavesFrequency=1.07) must be covered by many segments
// to avoid blocky polygons. The reference project uses a 2×2 plane with
// 512 segments (~256 verts/unit). On our 100-unit plane we need a
// proportionally higher segment count — 1024 gives ~10 verts/unit which
// already looks smooth; bump to 2048 for parity with the reference look.
const WATER_SEGMENTS = 1024;
const WATER_SIZE = 100;

interface WaterOptions {
  resolution?: number;
  environmentMap?: THREE.CubeTexture | null;
  opacity?: number;
  wavesAmplitude?: number;
  wavesFrequency?: number;
  wavesPersistence?: number;
  wavesLacunarity?: number;
  wavesIterations?: number;
  wavesSpeed?: number;
  troughColor?: string;
  surfaceColor?: string;
  peakColor?: string;
  peakThreshold?: number;
  troughThreshold?: number;
  fresnelScale?: number;
  fresnelPower?: number;
  horizonColor?: string;
}

export class Water implements Updatable {
  readonly mesh: THREE.Mesh;
  readonly mat: THREE.ShaderMaterial;
  private _resolution: number;

  constructor(options: WaterOptions = {}) {
    this._resolution = options.resolution ?? WATER_SEGMENTS;
    this.mat = new THREE.ShaderMaterial({
      vertexShader: waterVertexShader,
      fragmentShader: waterFragmentShader,
      uniforms: {
        uTime: { value: 0 },
        uOpacity: { value: options.opacity ?? 1.0 },
        uEnvironmentMap: { value: options.environmentMap ?? null },
        uWavesAmplitude: { value: options.wavesAmplitude ?? 0.025 },
        uWavesFrequency: { value: options.wavesFrequency ?? 1.07 },
        uWavesPersistence: { value: options.wavesPersistence ?? 0.3 },
        uWavesLacunarity: { value: options.wavesLacunarity ?? 2.18 },
        uWavesIterations: { value: options.wavesIterations ?? 8 },
        uWavesSpeed: { value: options.wavesSpeed ?? 0.4 },
        uTroughColor: { value: new THREE.Color(options.troughColor ?? '#186691') },
        uSurfaceColor: { value: new THREE.Color(options.surfaceColor ?? '#9bd8c0') },
        uPeakColor: { value: new THREE.Color(options.peakColor ?? '#bbd8e0') },
        uPeakThreshold: { value: options.peakThreshold ?? 0.08 },
        uPeakTransition: { value: 0.05 },
        uTroughThreshold: { value: options.troughThreshold ?? -0.01 },
        uTroughTransition: { value: 0.15 },
        uFresnelScale: { value: options.fresnelScale ?? 0.8 },
        uFresnelPower: { value: options.fresnelPower ?? 0.5 },
        uRadius: { value: WATER_SIZE / 2 },
        uHorizonColor: { value: new THREE.Color(options.horizonColor ?? '#cfe6f2') },
        uSunDirection: { value: SUN_DIRECTION.clone() },
        uSunColor: { value: SUN_COLOR.clone() },
        uShoreMap: { value: null },
        uShoreMapExtent: { value: 1 },
        uHasShoreMap: { value: 0 },
        uShallowDistance: { value: 9 },
        uUnderwaterColor: { value: new THREE.Color('#0e5a6e') },
        uUnderwaterFogDensity: { value: 0.035 },
        uRippleMap: { value: Water.createRippleTexture() },
      },
      transparent: true,
      depthTest: true,
      side: THREE.DoubleSide,
    });

    const geo = new THREE.PlaneGeometry(WATER_SIZE, WATER_SIZE, this._resolution, this._resolution);
    geo.rotateX(-Math.PI / 2);

    this.mesh = new THREE.Mesh(geo, this.mat);
    this.mesh.name = 'Water';
    this.mesh.position.y = 0;
    // Render before all other transparent objects (leaves, gems…) so they
    // always composite on top regardless of camera-distance sort order.
    this.mesh.renderOrder = -1;
  }

  /**
   * 256² tileable texture built once on the CPU from sums of periodic sine
   * waves (integer wave vectors → seamless tiling):
   *   RG = normalized slope (d/du, d/dv) of a small-ripple height field
   *   B  = coarse foam noise, A = fine foam noise (0..1)
   */
  private static createRippleTexture(size = 256): THREE.DataTexture {
    let seed = 1337;
    const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;

    type Wave = { kx: number; ky: number; phase: number; amp: number };
    const makeWaves = (count: number, kMin: number, kMax: number): Wave[] => {
      const waves: Wave[] = [];
      while (waves.length < count) {
        const kx = Math.round((rand() * 2 - 1) * kMax);
        const ky = Math.round((rand() * 2 - 1) * kMax);
        const k = Math.hypot(kx, ky);
        if (k < kMin || k > kMax) continue;
        waves.push({ kx, ky, phase: rand() * Math.PI * 2, amp: 1 / k });
      }
      return waves;
    };
    const ripples = makeWaves(24, 3, 16);
    const coarse = makeWaves(12, 2, 6);
    const fine = makeWaves(12, 6, 14);

    const n = size * size;
    const sx = new Float32Array(n), sy = new Float32Array(n);
    const nb = new Float32Array(n), na = new Float32Array(n);
    let maxSlope = 0;
    const range = (arr: Float32Array) => {
      let lo = Infinity, hi = -Infinity;
      for (const v of arr) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
      return [lo, hi - lo || 1];
    };

    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const i = y * size + x;
        const u = (x / size) * Math.PI * 2;
        const v = (y / size) * Math.PI * 2;
        let dx = 0, dy = 0, b = 0, a = 0;
        for (const w of ripples) {
          const c = Math.cos(w.kx * u + w.ky * v + w.phase) * w.amp;
          dx += c * w.kx;
          dy += c * w.ky;
        }
        for (const w of coarse) b += Math.sin(w.kx * u + w.ky * v + w.phase) * w.amp;
        for (const w of fine) a += Math.sin(w.kx * u + w.ky * v + w.phase) * w.amp;
        sx[i] = dx; sy[i] = dy; nb[i] = b; na[i] = a;
        maxSlope = Math.max(maxSlope, Math.abs(dx), Math.abs(dy));
      }
    }

    const [bLo, bRange] = range(nb);
    const [aLo, aRange] = range(na);
    const data = new Uint8Array(n * 4);
    for (let i = 0; i < n; i++) {
      data[i * 4] = Math.round((sx[i] / maxSlope * 0.5 + 0.5) * 255);
      data[i * 4 + 1] = Math.round((sy[i] / maxSlope * 0.5 + 0.5) * 255);
      data[i * 4 + 2] = Math.round(((nb[i] - bLo) / bRange) * 255);
      data[i * 4 + 3] = Math.round(((na[i] - aLo) / aRange) * 255);
    }

    const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.magFilter = THREE.LinearFilter;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.generateMipmaps = true;
    tex.anisotropy = 4;
    tex.needsUpdate = true;
    return tex;
  }

  /**
   * Shoreline signed-distance field (see Island.createShoreDistanceTexture),
   * centred on the origin and covering `extent` × `extent` world units.
   */
  setShoreMap(texture: THREE.Texture | null, extent: number): void {
    this.mat.uniforms.uShoreMap.value = texture;
    this.mat.uniforms.uShoreMapExtent.value = extent;
    this.mat.uniforms.uHasShoreMap.value = texture ? 1 : 0;
  }

  setEnvironmentMap(map: THREE.CubeTexture | null): void {
    this.mat.uniforms.uEnvironmentMap.value = map;
  }

  get resolution(): number {
    return this._resolution;
  }

  setResolution(resolution: number): void {
    if (this._resolution === resolution) return;
    this._resolution = resolution;

    this.mesh.geometry.dispose();
    const geo = new THREE.PlaneGeometry(WATER_SIZE, WATER_SIZE, resolution, resolution);
    geo.rotateX(-Math.PI / 2);
    this.mesh.geometry = geo;
  }

  update(_delta: number, elapsed: number): void {
    this.mat.uniforms.uTime.value = elapsed;
  }
}
