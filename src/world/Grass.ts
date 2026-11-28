import * as THREE from 'three';
import { ISLAND_TOP_RADIUS, BEACH_HIGH } from './Island';
import type { Island } from './Island';
import type { Updatable } from '../types';
import { createNoise3D } from '../utils/SimplexNoise';

/** Base blade dimensions at scale = 1. Both axes scale together to preserve aspect ratio. */
const BASE_BLADE_HEIGHT = 0.4;
const BASE_BLADE_HALF_WIDTH = 0.04;
const PLACE_RADIUS = ISLAND_TOP_RADIUS - 0.3;

/**
 * Grid spacing at density = 1. Higher density divides this step,
 * so more cells are sampled and more blades are placed.
 */
const BASE_GRID_STEP = 0.18;

/** Elevation range that counts as "green terrain". Lower bound shared with Island.BEACH_HIGH. */
const GRASS_MIN_ELEV = BEACH_HIGH;
const GRASS_MAX_ELEV = 1.2;

// Per-blade tints: lush vs. sun-dried patches, chosen by low-frequency noise.
const GRASS_LUSH = new THREE.Color(0x5a9a2e);
const GRASS_LUSH_LIGHT = new THREE.Color(0x86bb40);
const GRASS_DRY = new THREE.Color(0x93a345);

/**
 * Instanced low-poly grass blades with a vertex-shader wind sway.
 * Uses grid-based placement so every green terrain cell is covered.
 */
export class Grass implements Updatable {
  readonly mesh: THREE.InstancedMesh;
  private readonly uniforms: { uTime: { value: number } };

  /**
   * @param scale   Uniform blade size multiplier (default 1). Scales height and width together.
   * @param density Grid density multiplier (default 1). Use >1 for more blades, <1 for fewer.
   */
  constructor(island: Island, scale: number = 1, density: number = 3) {
    const gridStep = BASE_GRID_STEP / density;
    const positions = Grass.collectPositions(island, gridStep);

    const bladeHeight = BASE_BLADE_HEIGHT * scale;
    const bladeHalfWidth = BASE_BLADE_HALF_WIDTH * scale;
    const geo = Grass.makeBladeGeometry(bladeHeight, bladeHalfWidth);
    // Lambert so blades are lit by the sun/sky and receive tree & mountain shadows.
    const mat = new THREE.MeshLambertMaterial({
      vertexColors: true,
      side: THREE.DoubleSide,
    });

    this.uniforms = { uTime: { value: 0 } };

    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = this.uniforms.uTime;

      shader.vertexShader = shader.vertexShader.replace(
        '#include <common>',
        `#include <common>
         uniform float uTime;`,
      );
      shader.vertexShader = shader.vertexShader.replace(
        '#include <begin_vertex>',
        `vec3 transformed = position;
         #ifdef USE_INSTANCING
           vec3 iPos = vec3(instanceMatrix[3]);
         #else
           vec3 iPos = vec3(0.0);
         #endif
         float seed = iPos.x * 0.7 + iPos.z * 0.4;
         float gust = sin(uTime * 1.6 + seed) * 0.5 + sin(uTime * 0.7 + seed * 1.3) * 0.5;
         float topMask = smoothstep(0.0, ${bladeHeight.toFixed(4)}, transformed.y);
         transformed.x += gust * 0.18 * topMask;
         transformed.z += gust * 0.10 * topMask;`,
      );
      // Blades use an upward normal; keep it for back faces too, otherwise
      // DoubleSide flips it and half the blades render dark.
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <normal_fragment_begin>',
        `#include <normal_fragment_begin>
         normal = normalize( vNormal );`,
      );
    };

    this.mesh = new THREE.InstancedMesh(geo, mat, positions.length);
    this.mesh.name = 'Grass';
    this.mesh.frustumCulled = false;
    this.mesh.receiveShadow = true;
    // Layer 1 (like the water) is seen by the main camera but skipped by the
    // reflection cube camera: ~100k blades × 6 cube faces for an invisible
    // detail in a 128px reflection was the single most expensive draw.
    this.mesh.layers.set(1);
    this.populate(positions);
  }

  /** Phase 1 – scan the green zone on a grid and collect every valid (x, y, z). */
  private static collectPositions(island: Island, gridStep: number): Float32Array {
    const tmp: number[] = [];
    const r2 = PLACE_RADIUS * PLACE_RADIUS;
    const jitter = gridStep * 0.45;

    for (let x = -PLACE_RADIUS; x <= PLACE_RADIUS; x += gridStep) {
      for (let z = -PLACE_RADIUS; z <= PLACE_RADIUS; z += gridStep) {
        if (x * x + z * z > r2) continue;

        const jx = x + (Math.random() * 2 - 1) * jitter;
        const jz = z + (Math.random() * 2 - 1) * jitter;
        const y = island.getElevationAt(jx, jz);

        if (y >= GRASS_MIN_ELEV && y <= GRASS_MAX_ELEV) {
          tmp.push(jx, y, jz);
        }
      }
    }

    return new Float32Array(tmp);
  }

  /** Phase 2 – write every collected position into the InstancedMesh. */
  private populate(positions: Float32Array): void {
    const dummy = new THREE.Object3D();
    const tmpColor = new THREE.Color();
    const count = positions.length / 3;
    const patchNoise = createNoise3D(7);

    for (let i = 0; i < count; i++) {
      const x = positions[i * 3];
      const y = positions[i * 3 + 1];
      const z = positions[i * 3 + 2];

      dummy.position.set(x, y, z);
      dummy.rotation.set(0, Math.random() * Math.PI * 2, 0);
      const s = 0.7 + Math.random() * 0.7;
      dummy.scale.set(s, s, s);
      dummy.updateMatrix();
      this.mesh.setMatrixAt(i, dummy.matrix);

      const dryness = THREE.MathUtils.smoothstep(patchNoise(x * 0.12, 0, z * 0.12), 0.2, 0.9) * 0.45;
      tmpColor.copy(GRASS_LUSH)
        .lerp(GRASS_LUSH_LIGHT, Math.random() * 0.6)
        .lerp(GRASS_DRY, dryness + Math.random() * 0.1)
        .multiplyScalar(0.85 + Math.random() * 0.25);
      this.mesh.setColorAt(i, tmpColor);
    }

    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }

  private static makeBladeGeometry(height: number, halfWidth: number): THREE.BufferGeometry {
    const geo = new THREE.BufferGeometry();
    const positions = new Float32Array([
      -halfWidth, 0, 0,
      halfWidth, 0, 0,
      0, height, 0,
    ]);
    const normals = new Float32Array([0, 1, 0, 0, 1, 0, 0, 1, 0]);
    // Darker roots fake the ambient occlusion inside a dense lawn.
    const colors = new Float32Array([
      0.38, 0.38, 0.38,
      0.38, 0.38, 0.38,
      1.00, 1.00, 1.00,
    ]);
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    return geo;
  }

  update(_delta: number, elapsed: number): void {
    this.uniforms.uTime.value = elapsed;
  }
}
