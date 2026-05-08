import * as THREE from 'three';
import type { Updatable } from '../types';

const WATER_SIZE = 100;
const WATER_SEGMENTS = 128;
const OCEAN_SHALLOW = 0x2a8ca0;
const OCEAN_DEEP = 0x1560a0;
const FOAM_COLOR = 0xb3ffff;

/**
 * Advanced animated water with foam, sparkles, and scrolling contours.
 * Adapted from tinyskies.
 */
export class Water implements Updatable {
  readonly mesh: THREE.Mesh;
  private readonly uniforms: {
    oceanTime: { value: number };
    oceanShallow: { value: THREE.Color };
    oceanDeep: { value: THREE.Color };
    foamColor: { value: THREE.Color };
  };

  constructor() {
    const geo = new THREE.PlaneGeometry(WATER_SIZE, WATER_SIZE, WATER_SEGMENTS, WATER_SEGMENTS);
    geo.rotateX(-Math.PI / 2);

    this.uniforms = {
      oceanTime: { value: 0 },
      oceanShallow: { value: new THREE.Color(OCEAN_SHALLOW) },
      oceanDeep: { value: new THREE.Color(OCEAN_DEEP) },
      foamColor: { value: new THREE.Color(FOAM_COLOR) },
    };

    const mat = new THREE.MeshPhongMaterial({
      color: OCEAN_SHALLOW,
      flatShading: true,
      shininess: 32,
      transparent: true,
      opacity: 0.8,
    });

    mat.onBeforeCompile = (shader) => {
      shader.uniforms.oceanTime = this.uniforms.oceanTime;
      shader.uniforms.oceanShallow = this.uniforms.oceanShallow;
      shader.uniforms.oceanDeep = this.uniforms.oceanDeep;
      shader.uniforms.foamColor = this.uniforms.foamColor;

      shader.vertexShader = shader.vertexShader.replace(
        '#include <common>',
        `#include <common>
         varying vec3 vWorldPos;
         varying float vDepth;
         uniform float oceanTime;`
      );

      shader.vertexShader = shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
        vec3 transformed = position;
        float dist = length(transformed.xz);
        // Simple wave displacement
        float w = sin(transformed.x * 0.4 + oceanTime * 1.5) * 0.05 +
                  cos(transformed.z * 0.5 + oceanTime * 1.2) * 0.05;
        transformed.y += w;
        vWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
        vDepth = smoothstep(0.0, 30.0, dist);
        `
      );

      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <common>',
        `#include <common>
         uniform float oceanTime;
         uniform vec3 oceanShallow;
         uniform vec3 oceanDeep;
         uniform vec3 foamColor;
         varying vec3 vWorldPos;
         varying float vDepth;`
      );

      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
         diffuseColor.rgb = mix(oceanShallow, oceanDeep, vDepth);
        `
      );

      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <dithering_fragment>',
        `
        vec3 wp = vWorldPos;
        
        // Open ocean foam
        float w1 = sin(wp.x * 4.3 + wp.y * 2.7 + wp.z * 1.1 + oceanTime * 1.6) * 0.5 + 0.5;
        float w2 = sin(wp.y * 3.7 + wp.z * 5.3 + wp.x * 0.7 - oceanTime * 1.7) * 0.5 + 0.5;
        float w4 = sin(wp.x * 1.7 + wp.z * 2.9 - wp.y * 1.3 + oceanTime * 1.5) * 0.5 + 0.5;
        float w6 = sin(wp.z * 4.1 - wp.y * 0.7 + wp.x * 3.3 + oceanTime * 1.8) * 0.5 + 0.5;
        float foam = w1 * w2 * w4 * w6;
        foam = 1.0 - smoothstep(0.02, 0.15, foam);
        gl_FragColor.rgb += foamColor * foam * 0.4;

        // Sparkles
        float sp1 = sin(wp.x * 4.0 + wp.z * 0.9 + oceanTime * 3.5);
        float sp2 = sin(wp.z * 2.9 + wp.x * 1.3 - oceanTime * 2.8);
        float sparkle = smoothstep(0.95, 0.99, sp1 * sp2);
        gl_FragColor.rgb += vec3(1.0, 1.0, 1.0) * sparkle * 0.5;

        #include <dithering_fragment>
        `
      );
    };

    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.name = 'Water';
    this.mesh.position.y = 0; // Sea level
    this.mesh.receiveShadow = true;
  }

  update(_delta: number, elapsed: number): void {
    this.uniforms.oceanTime.value = elapsed;
  }
}
