import * as THREE from 'three';

const HORIZON_COLOR = new THREE.Color(0x9ed8cc);
const FOG_DENSITY = 0.008;

export function applySky(scene: THREE.Scene): void {
  scene.background = new THREE.Color(HORIZON_COLOR);
  scene.fog = new THREE.FogExp2(HORIZON_COLOR.getHex(), FOG_DENSITY);

  const skyGeo = new THREE.SphereGeometry(180, 32, 16);
  const skyMat = new THREE.ShaderMaterial({
    uniforms: {
      uTopColor: { value: new THREE.Color(0x0d3360) },
      uMidColor: { value: new THREE.Color(0x2a7bbf) },
      uHorizonColor: { value: new THREE.Color(HORIZON_COLOR) },
      uSunDir: { value: new THREE.Vector3(-0.56, 0.77, 0.30) },
    },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uTopColor;
      uniform vec3 uMidColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uSunDir;
      varying vec3 vDir;

      void main() {
        float y = vDir.y;

        vec3 color = mix(uHorizonColor, uMidColor, smoothstep(0.0, 0.32, y));
        color = mix(color, uTopColor, smoothstep(0.22, 0.88, y));

        // Warm golden glow near the sun direction at the horizon
        float horizFade = smoothstep(0.35, -0.08, y);
        float dirFade   = smoothstep(0.20, 0.85, dot(vDir, uSunDir));
        vec3 warmColor  = vec3(0.96, 0.64, 0.22);
        color = mix(color, warmColor, horizFade * dirFade * 0.72);

        // Bright sun halo
        float halo = smoothstep(0.55, 0.95, dot(vDir, uSunDir)) * smoothstep(0.55, 0.0, y);
        color = mix(color, vec3(1.0, 0.88, 0.62), halo * 0.55);

        gl_FragColor = vec4(color, 1.0);
      }
    `,
    side: THREE.BackSide,
    depthWrite: false,
  });

  const sky = new THREE.Mesh(skyGeo, skyMat);
  sky.name = 'Sky';
  sky.renderOrder = -100;
  scene.add(sky);
}
