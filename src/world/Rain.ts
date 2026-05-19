import {
    Mesh,
    PlaneGeometry,
    ShaderMaterial,
    Scene,
    OrthographicCamera,
    DataTexture,
    FramebufferTexture,
    RepeatWrapping,
    LinearFilter,
    RGBAFormat,
    UnsignedByteType,
    Vector2,
    type WebGLRenderer,
} from "three";

/* ── Config ─────────────────────────────────────────────────────────── */

const NOISE_SIZE = 256;

/* ── Glass droplets shader (adapted from Shadertoy) ─────────────────── */

const glassVert = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
  `;

const glassFrag = `
  uniform sampler2D sceneTex;
  uniform sampler2D noiseTex;
  uniform vec2 resolution;
  uniform float opacity;
  
  varying vec2 vUv;
  
  void main() {
    vec2 u = vUv;
    vec2 n = texture2D(noiseTex, u * 0.1).rg;
  
    vec4 original = texture2D(sceneTex, u);
    vec4 f = original;
  
    for (float r = 4.0; r > 0.0; r -= 1.0) {
      vec2 x = resolution * r * 0.009;
      vec2 nShift = (n - 0.5) * 0.8 / 6.28318;
  
      vec2 cellCoord = floor(u * x + nShift + 0.25) / x;
      vec4 d = texture2D(noiseTex, cellCoord);
  
      vec2 p = 6.28318 * u * x + (n - 0.5) * 0.8;
      vec2 s = sin(p);
  
      // Use static random value (d.g) to create fixed droplets, no time loop
      float t = (s.x + s.y) * max(0.0, 1.0 - d.g * 1.2);
  
      if (d.r < (5.0 - r) * 0.056 && t > 0.5) {
        vec3 v = normalize(-vec3(cos(p), mix(0.2, 2.0, t - 0.5)));
        f = texture2D(sceneTex, u - v.xy * 0.4);
      }
    }
  
    gl_FragColor = vec4(mix(original.rgb, f.rgb, opacity), 1.0);
  }
  `;

/* ── Helpers ────────────────────────────────────────────────────────── */

function createNoiseTexture(): DataTexture {
    const data = new Uint8Array(NOISE_SIZE * NOISE_SIZE * 4);
    for (let i = 0; i < data.length; i++) {
        data[i] = Math.floor(Math.random() * 256);
    }
    const tex = new DataTexture(data, NOISE_SIZE, NOISE_SIZE, RGBAFormat, UnsignedByteType);
    tex.wrapS = RepeatWrapping;
    tex.wrapT = RepeatWrapping;
    tex.minFilter = LinearFilter;
    tex.magFilter = LinearFilter;
    tex.needsUpdate = true;
    return tex;
}

const _size = new Vector2();

/* ── RainOverlay class ──────────────────────────────────────────────── */

export class RainOverlay {
    private glassScene: Scene;
    private orthoCamera: OrthographicCamera;

    private glassMesh: Mesh;
    private glassMat: ShaderMaterial;
    private glassGeo: PlaneGeometry;

    private noiseTex: DataTexture;
    private sceneTex: FramebufferTexture;
    private bufW = 0;
    private bufH = 0;

    private currentWeight = 0;

    constructor() {
        this.glassScene = new Scene();
        this.orthoCamera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);

        this.noiseTex = createNoiseTexture();
        this.sceneTex = new FramebufferTexture(1, 1);
        this.sceneTex.minFilter = LinearFilter;
        this.sceneTex.magFilter = LinearFilter;

        this.glassGeo = new PlaneGeometry(2, 2);
        this.glassMat = new ShaderMaterial({
            vertexShader: glassVert,
            fragmentShader: glassFrag,
            uniforms: {
                sceneTex: { value: this.sceneTex },
                noiseTex: { value: this.noiseTex },
                resolution: { value: new Vector2(1, 1) },
                opacity: { value: 0 },
            },
            depthTest: false,
            depthWrite: false,
        });
        this.glassMesh = new Mesh(this.glassGeo, this.glassMat);
        this.glassMesh.visible = false;
        this.glassScene.add(this.glassMesh);
    }

    private ensureSize(renderer: WebGLRenderer) {
        renderer.getDrawingBufferSize(_size);
        if (_size.x === this.bufW && _size.y === this.bufH) return;
        this.bufW = _size.x;
        this.bufH = _size.y;
        this.sceneTex.dispose();
        this.sceneTex = new FramebufferTexture(this.bufW, this.bufH);
        this.sceneTex.minFilter = LinearFilter;
        this.sceneTex.magFilter = LinearFilter;
        this.glassMat.uniforms.sceneTex.value = this.sceneTex;
        this.glassMat.uniforms.resolution.value.set(this.bufW, this.bufH);
    }

    update(_dt: number, rainWeight: number) {
        this.currentWeight = rainWeight;
        if (rainWeight <= 0) {
            this.glassMesh.visible = false;
            return;
        }

        this.glassMat.uniforms.opacity.value = rainWeight;
        this.glassMesh.visible = true;
    }

    render(renderer: WebGLRenderer) {
        if (this.currentWeight <= 0) return;

        this.ensureSize(renderer);

        if (this.glassMesh.visible) {
            renderer.copyFramebufferToTexture(this.sceneTex);
            renderer.autoClear = false;
            renderer.render(this.glassScene, this.orthoCamera);
            renderer.autoClear = true;
        }
    }

    dispose() {
        this.glassGeo.dispose();
        this.glassMat.dispose();
        this.noiseTex.dispose();
        this.sceneTex.dispose();
    }
}
