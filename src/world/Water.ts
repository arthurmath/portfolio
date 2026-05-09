import * as THREE from 'three';
import type { Updatable } from '../types';
import waterVertexShader from './shaders/water.vert?raw';
import waterFragmentShader from './shaders/water.frag?raw';

const WATER_SIZE = 100;
const WATER_SEGMENTS = 400;

interface WaterOptions {
  resolution?: number;
  environmentMap?: THREE.CubeTexture | null;
}

export class Water implements Updatable {
  readonly mesh: THREE.Mesh;
  private readonly mat: THREE.ShaderMaterial;

  constructor(options: WaterOptions = {}) {
    this.mat = new THREE.ShaderMaterial({
      vertexShader: waterVertexShader,
      fragmentShader: waterFragmentShader,
      uniforms: {
        uTime: { value: 0 },
        uOpacity: { value: 1.0 },
        uEnvironmentMap: { value: options.environmentMap ?? null },
        uWavesAmplitude: { value: 0.025 },
        uWavesFrequency: { value: 1.07 },
        uWavesPersistence: { value: 0.3 },
        uWavesLacunarity: { value: 2.18 },
        uWavesIterations: { value: 8 },
        uWavesSpeed: { value: 0.4 },
        uTroughColor: { value: new THREE.Color('#186691') },
        uSurfaceColor: { value: new THREE.Color('#9bd8c0') },
        uPeakColor: { value: new THREE.Color('#bbd8e0') },
        uPeakThreshold: { value: 0.08 },
        uPeakTransition: { value: 0.05 },
        uTroughThreshold: { value: -0.01 },
        uTroughTransition: { value: 0.15 },
        uFresnelScale: { value: 0.8 },
        uFresnelPower: { value: 0.5 },
        uRadius: { value: WATER_SIZE / 2 },
      },
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    const resolution = options.resolution ?? WATER_SEGMENTS;
    const geo = new THREE.PlaneGeometry(WATER_SIZE, WATER_SIZE, resolution, resolution);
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

  update(_delta: number, elapsed: number): void {
    this.mat.uniforms.uTime.value = elapsed;
  }
}
