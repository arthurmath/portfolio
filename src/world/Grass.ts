import * as THREE from 'three';
import { ISLAND_TOP_RADIUS } from './Island';
import type { Island } from './Island';
import type { Updatable } from '../types';

const BLADE_COUNT = 16000;
const BLADE_HEIGHT = 1.0;
const BLADE_HALF_WIDTH = 0.04;
const PLACE_RADIUS = ISLAND_TOP_RADIUS - 0.3;

/** Elevation range that counts as "green terrain" — below this is beach, above is mountain. */
const GRASS_MIN_ELEV = 0.45;
const GRASS_MAX_ELEV = 1.2;

const GRASS_BASE = new THREE.Color(0x60c824);
const GRASS_TIP = new THREE.Color(0xb4f040);

/**
 * Instanced low-poly grass blades with a vertex-shader wind sway.
 * One draw call, no per-frame CPU work beyond pushing the time uniform.
 */
export class Grass implements Updatable {
  readonly mesh: THREE.InstancedMesh;
  private readonly uniforms: { uTime: { value: number } };

  constructor(island: Island) {
    const geo = Grass.makeBladeGeometry();

    const mat = new THREE.MeshBasicMaterial({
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
         float topMask = smoothstep(0.05, ${BLADE_HEIGHT.toFixed(2)}, transformed.y);
         transformed.x += gust * 0.18 * topMask;
         transformed.z += gust * 0.10 * topMask;`,
      );
    };

    this.mesh = new THREE.InstancedMesh(geo, mat, BLADE_COUNT);
    this.mesh.name = 'Grass';
    this.mesh.frustumCulled = false;
    this.populate(island);
  }

  private static makeBladeGeometry(): THREE.BufferGeometry {
    const geo = new THREE.BufferGeometry();
    const positions = new Float32Array([
      -BLADE_HALF_WIDTH, 0, 0,
       BLADE_HALF_WIDTH, 0, 0,
       0, BLADE_HEIGHT, 0,
    ]);
    const normals = new Float32Array([0, 1, 0, 0, 1, 0, 0, 1, 0]);
    // Slight darkening at the base (natural AO), bright at the tip.
    const colors = new Float32Array([
      0.68, 0.68, 0.68,
      0.68, 0.68, 0.68,
      1.00, 1.00, 1.00,
    ]);
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    return geo;
  }

  private populate(island: Island): void {
    const dummy = new THREE.Object3D();
    const tmpColor = new THREE.Color();

    let placed = 0;
    let attempts = 0;
    const maxAttempts = BLADE_COUNT * 8;

    while (placed < BLADE_COUNT && attempts < maxAttempts) {
      attempts++;
      const r = Math.sqrt(Math.random()) * PLACE_RADIUS;
      const theta = Math.random() * Math.PI * 2;
      const x = Math.cos(theta) * r;
      const z = Math.sin(theta) * r;
      const y = island.getElevationAt(x, z);

      if (y < GRASS_MIN_ELEV || y > GRASS_MAX_ELEV) continue;

      dummy.position.set(x, y, z);
      dummy.rotation.set(0, Math.random() * Math.PI * 2, 0);
      const s = 0.7 + Math.random() * 0.7;
      dummy.scale.set(s, s, s);
      dummy.updateMatrix();
      this.mesh.setMatrixAt(placed, dummy.matrix);

      tmpColor.copy(GRASS_BASE).lerp(GRASS_TIP, Math.random() * 0.75);
      this.mesh.setColorAt(placed, tmpColor);
      placed++;
    }

    // Hide any unplaced blade slots
    if (placed < BLADE_COUNT) {
      dummy.position.set(0, -999, 0);
      dummy.scale.set(0, 0, 0);
      dummy.updateMatrix();
      for (let i = placed; i < BLADE_COUNT; i++) {
        this.mesh.setMatrixAt(i, dummy.matrix);
      }
    }

    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }

  update(_delta: number, elapsed: number): void {
    this.uniforms.uTime.value = elapsed;
  }
}
