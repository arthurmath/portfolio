import * as THREE from 'three';
import type { Updatable } from '../types';

const WATER_RADIUS = 80;
const WATER_SEGMENTS = 64;
const WATER_COLOR = 0x2aa6ff;
const WATER_HIGHLIGHT = 0x9be3ff;

/**
 * Low-poly animated water disc surrounding the island.
 * The wave displacement happens entirely in the vertex shader so the CPU
 * does no per-frame work beyond pushing the time uniform.
 */
export class Water implements Updatable {
  readonly mesh: THREE.Mesh;
  private readonly uniforms: { uTime: { value: number } };

  constructor() {
    const geo = new THREE.CircleGeometry(WATER_RADIUS, WATER_SEGMENTS);
    geo.rotateX(-Math.PI / 2);

    const mat = new THREE.MeshLambertMaterial({
      color: WATER_COLOR,
      flatShading: true,
    });

    this.uniforms = { uTime: { value: 0 } };

    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = this.uniforms.uTime;
      shader.uniforms.uHighlight = { value: new THREE.Color(WATER_HIGHLIGHT) };

      shader.vertexShader = shader.vertexShader.replace(
        '#include <common>',
        `#include <common>
         uniform float uTime;
         varying float vWave;`,
      );
      shader.vertexShader = shader.vertexShader.replace(
        '#include <begin_vertex>',
        `vec3 transformed = position;
         float w =
           sin(transformed.x * 0.18 + uTime * 0.9) * 0.18 +
           cos(transformed.z * 0.22 + uTime * 1.1) * 0.14;
         transformed.y += w;
         vWave = w;`,
      );

      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <common>',
        `#include <common>
         uniform vec3 uHighlight;
         varying float vWave;`,
      );
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <dithering_fragment>',
        `#include <dithering_fragment>
         float h = smoothstep(0.05, 0.28, vWave);
         gl_FragColor.rgb = mix(gl_FragColor.rgb, uHighlight, h * 0.35);`,
      );
    };

    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.name = 'Water';
    this.mesh.position.y = -0.4;
    this.mesh.renderOrder = -1;
  }

  update(_delta: number, elapsed: number): void {
    this.uniforms.uTime.value = elapsed;
  }
}
