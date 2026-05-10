import * as THREE from 'three';
import type { Updatable } from '../types';
import waterVertexShader from './shaders/water.vert?raw';
import waterFragmentShader from './shaders/water.frag?raw';

const WATER_SIZE = 100;
// The shader samples noise in world space, so the smallest noise wavelength
// (~1 world unit at uWavesFrequency=1.07) must be covered by many segments
// to avoid blocky polygons. The reference project uses a 2×2 plane with
// 512 segments (~256 verts/unit). On our 100-unit plane we need a
// proportionally higher segment count — 1024 gives ~10 verts/unit which
// already looks smooth; bump to 2048 for parity with the reference look.
const WATER_SEGMENTS = 1024;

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
        uHorizonColor: { value: new THREE.Color(options.horizonColor ?? '#cce0ed') },
      },
      transparent: true,
      // depthWrite: false,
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
