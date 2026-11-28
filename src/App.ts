import * as THREE from 'three';

import { createRenderer, attachResizeHandler } from './core/Renderer';
import { createCamera } from './core/Camera';
import { Loop } from './core/Loop';

import { createLights } from './world/Lights';
import { Sky } from './world/Sky';
import { Island } from './world/Island';
import { Water } from './world/Water';
import { Grass } from './world/Grass';
import { Jake } from './world/Jake';
import { WorldObjects } from './world/WorldObjects';
import { Icosaedre } from './world/Icosahedron';
import { Qubit } from './world/Qubit';
import { RainOverlay } from './world/Rain';
import { GlassPanel } from './world/GlassPanel';

import { stops } from './data/stops';

// Aerial perspective above the sea, murky blue-green below it.
const HAZE_COLOR = new THREE.Color('#c3deec');
const HAZE_DENSITY = 0.008;
const UNDERWATER_COLOR = new THREE.Color('#0e5a6e');
const UNDERWATER_DENSITY = 0.045;
const SHORE_MAP_EXTENT = 56;

// Click-and-drag "look around": small rotation offset on top of the camera path.
const LOOK_SENSITIVITY = 0.0007; // radians per pixel dragged
const LOOK_MAX_YAW = 0.12;
const LOOK_MAX_PITCH = 0.06;
const LOOK_DAMPING = 6;
const WORLD_UP = new THREE.Vector3(0, 1, 0);
import { terrainData } from './data/terrain';

import { AssetLoader } from './utils/AssetLoader';
import { QuaternionCurve } from './utils/Quaternions';


export class App {
  private readonly canvas: HTMLCanvasElement;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly lights: THREE.Object3D[];
  private readonly assets = new AssetLoader();
  private readonly scene = new THREE.Scene();
  private readonly loop = new Loop();

  private readonly water: Water;
  private readonly fog: THREE.FogExp2;
  private readonly hazeDensity: number;
  private skyBackground = new THREE.Color();
  private readonly rainOverlay: RainOverlay;

  private readonly glassPanel: GlassPanel;
  private readonly fixedPanels: Map<string, GlassPanel> = new Map();
  private readonly panelTargetPositions: Map<string, THREE.Vector3> = new Map();
  private readonly panelTargetRotations: Map<string, THREE.Euler> = new Map();

  private scrollProgress = 0;
  private targetScrollProgress = 0;
  private pathPositionsCurve: THREE.CatmullRomCurve3 | null = null;
  private pathQuaternionsCurve: QuaternionCurve | null = null;

  private flying = false;
  private wasUnderwater = true;
  private dropletTimer = 0;
  private lastTouchY = 0;

  private dragPointerId: number | null = null;
  private dragStartX = 0;
  private dragStartY = 0;
  private lookYaw = 0;
  private lookPitch = 0;
  private targetLookYaw = 0;
  private targetLookPitch = 0;
  private detachResize: () => void = () => { };

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.camera = createCamera();
    this.lights = createLights();
    this.renderer = createRenderer(canvas);

    const skyColor = terrainData.skyColor ?? '#cce0ed';
    this.hazeDensity = terrainData.fogDensity || HAZE_DENSITY;
    this.fog = new THREE.FogExp2(HAZE_COLOR.getHex(), this.hazeDensity);
    this.scene.fog = this.fog;

    for (const light of this.lights) this.scene.add(light);

    const savedDeltas = Object.keys(terrainData.sculptDeltas).length > 0 ? terrainData.sculptDeltas : undefined;
    const island = new Island(terrainData.seed, savedDeltas);
    this.scene.add(island.group);

    const sky = new Sky(this.camera, this.scene, this.renderer, skyColor);
    this.scene.add(sky.mesh);
    this.skyBackground.set(skyColor);

    const grass = new Grass(island);
    this.scene.add(grass.mesh);

    const worldObjects = new WorldObjects(terrainData.objects, this.assets);
    this.scene.add(worldObjects.group);

    const jake = new Jake();
    if (terrainData.jake) {
      jake.group.position.set(...terrainData.jake.position);
      jake.group.rotation.y = terrainData.jake.rotationY;
      jake.group.scale.setScalar(terrainData.jake.scale ?? 1);
      this.scene.add(jake.group);
    }

    const icosaedre = new Icosaedre();
    if (terrainData.icosahedron) {
      icosaedre.group.position.set(...terrainData.icosahedron.position);
      icosaedre.group.rotation.y = terrainData.icosahedron.rotationY;
      icosaedre.group.scale.setScalar(terrainData.icosahedron.scale ?? 1);
      this.scene.add(icosaedre.group);
    }

    const qubit = new Qubit(terrainData.qubit?.scale ?? 1);
    if (terrainData.qubit) {
      qubit.group.position.set(...terrainData.qubit.position);
      qubit.group.rotation.y = terrainData.qubit.rotationY;
      this.scene.add(qubit.group);
    }

    this.water = new Water(terrainData.water);
    this.water.setEnvironmentMap(sky.environmentMap);
    this.water.setShoreMap(island.createShoreDistanceTexture(SHORE_MAP_EXTENT), SHORE_MAP_EXTENT);
    // Keep the water on its own layer so the cube camera (which only renders
    // layer 0) does not see the water surface and cause self-reflection issues.
    this.water.mesh.layers.set(1);
    this.camera.layers.enable(1);
    this.scene.add(this.water.mesh);

    this.glassPanel = new GlassPanel(this.scene);
    this.glassPanel.setEnvironmentMap(sky.environmentMap);

    if (terrainData.glassPanel) {
      const gp = terrainData.glassPanel;
      GlassPanel.setGlassColor(gp.color);
      GlassPanel.setGlassOpacity(gp.opacity);
      GlassPanel.setGlassRoughness(gp.roughness);
      GlassPanel.setGlassMetalness(gp.metalness);
      GlassPanel.setGlassReflectivity(gp.reflectivity);
    }

    // Create panels for all stops
    for (let i = 0; i < stops.length; i++) {
      const section = stops[i];
      const panel = new GlassPanel(this.scene);
      panel.setEnvironmentMap(sky.environmentMap);
      panel.updateContent(section);

      if (section.panelPosition) {
        panel.group.position.set(...section.panelPosition);
      }
      if (section.panelRotation) {
        panel.group.rotation.set(...section.panelRotation);
      }

      this.fixedPanels.set(section.id, panel);
      this.panelTargetPositions.set(section.id, panel.group.position.clone());
      this.panelTargetRotations.set(section.id, panel.group.rotation.clone());

      // Initial state: below ground, invisible, small, and rotated (except the 1st panel)
      if (i > 0) {
        panel.group.position.y -= 3;
        panel.group.visible = false;
        panel.group.scale.setScalar(0.01);
        panel.group.rotation.y += Math.PI * 2;
      } else {
        panel.group.visible = true;
      }
    }

    for (const group of [jake.group, icosaedre.group]) {
      group.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) obj.castShadow = true;
      });
    }

    this.rainOverlay = new RainOverlay();

    const path = terrainData.cameraPath || [];
    if (path.length > 1) {
      this.pathPositionsCurve = new THREE.CatmullRomCurve3(path.map(p => new THREE.Vector3(...p.position)));

      const quaternions = path.map(p => {
        const dummyCam = new THREE.PerspectiveCamera();
        dummyCam.position.set(...p.position);
        dummyCam.lookAt(new THREE.Vector3(...p.lookAt));
        dummyCam.rotateZ(p.roll ?? 0);
        return dummyCam.quaternion.clone();
      });
      this.pathQuaternionsCurve = new QuaternionCurve(quaternions);

      const pos = this.pathPositionsCurve.getPoint(0);
      const quat = this.pathQuaternionsCurve.getPoint(0);
      this.camera.position.copy(pos);
      this.camera.quaternion.copy(quat);
    }
    this.canvas.addEventListener('wheel', this.handleWheel, { passive: false });
    this.canvas.addEventListener('touchstart', this.handleTouchStart, { passive: true });
    this.canvas.addEventListener('touchmove', this.handleTouchMove, { passive: false });
    this.canvas.addEventListener('pointerdown', this.handlePointerDown);
    this.canvas.addEventListener('pointermove', this.handlePointerMove);
    this.canvas.addEventListener('pointerup', this.handlePointerUp);
    this.canvas.addEventListener('pointercancel', this.handlePointerUp);

    this.loop.add(sky);
    this.loop.add(this.water);
    this.loop.add(grass);
    this.loop.add(jake);
    this.loop.add(icosaedre);
    this.loop.add(qubit);

    this.loop.add({
      update: (dt: number) => {
        if (!this.flying && this.pathPositionsCurve && this.pathQuaternionsCurve) {
          this.scrollProgress = THREE.MathUtils.damp(this.scrollProgress, this.targetScrollProgress, 2, dt);
          const pos = this.pathPositionsCurve.getPoint(this.scrollProgress);
          const quat = this.pathQuaternionsCurve.getPoint(this.scrollProgress);
          this.camera.position.copy(pos);
          this.camera.quaternion.copy(quat);

          // Drag-to-look offset: yaw around world up, pitch around the camera's own X axis.
          this.lookYaw = THREE.MathUtils.damp(this.lookYaw, this.targetLookYaw, LOOK_DAMPING, dt);
          this.lookPitch = THREE.MathUtils.damp(this.lookPitch, this.targetLookPitch, LOOK_DAMPING, dt);
          this.camera.rotateOnWorldAxis(WORLD_UP, this.lookYaw);
          this.camera.rotateX(this.lookPitch);

          // Update panels elevation
          for (let i = 0; i < stops.length; i++) {
            const section = stops[i];
            const panel = this.fixedPanels.get(section.id);
            const targetPos = this.panelTargetPositions.get(section.id);
            const targetRot = this.panelTargetRotations.get(section.id);
            if (!panel || !targetPos || !targetRot || section.appearanceProgress === undefined) continue;

            if (i === 0) {
              // First panel is always visible and at its target state
              panel.group.position.y = targetPos.y;
              panel.group.rotation.copy(targetRot);
              panel.group.scale.setScalar(1);
              panel.group.visible = true;
              continue;
            }

            const appearanceProgress = section.appearanceProgress;
            // Animation happens over a 0.05 range of scrollProgress, starting at appearanceProgress
            const animWindow = 0.1;
            const t = THREE.MathUtils.smoothstep(this.scrollProgress, appearanceProgress, appearanceProgress + animWindow);

            panel.group.position.y = targetPos.y - 5 * (1 - t);
            panel.group.scale.setScalar(THREE.MathUtils.lerp(0.1, 1, t));
            panel.group.rotation.y = targetRot.y + (1 - t) * Math.PI * 2;
            panel.group.visible = t > 0;
          }
        }

        const isUnderwater = this.camera.position.y < 0;
        if (isUnderwater !== this.wasUnderwater) this.applyAtmosphere(isUnderwater);
        if (this.wasUnderwater && !isUnderwater) {
          // Camera came out of the water
          this.dropletTimer = 4.0;
        }
        this.wasUnderwater = isUnderwater;

        if (this.dropletTimer > 0) {
          this.dropletTimer -= dt;
        }

        // Rain duration: Fade out droplets over the last 3 seconds
        const rainWeight = Math.max(0, Math.min(1, this.dropletTimer / 3.0));
        this.rainOverlay.update(dt, rainWeight);
      }
    });

    // Everything that casts shadows is static or slow (trees, terrain, Jake,
    // the turning icosahedron), so refresh the sun's shadow map every 3rd frame.
    this.renderer.shadowMap.autoUpdate = false;
    let frame = 0;
    this.loop.setRenderFn(() => {
      if (frame++ % 3 === 0) this.renderer.shadowMap.needsUpdate = true;
      this.renderer.render(this.scene, this.camera);
      this.rainOverlay.render(this.renderer);
    });

    this.applyAtmosphere(this.camera.position.y < 0);
    this.detachResize = attachResizeHandler(this.renderer, this.camera);
  }

  private applyAtmosphere(underwater: boolean): void {
    this.fog.color.copy(underwater ? UNDERWATER_COLOR : HAZE_COLOR);
    this.fog.density = underwater ? UNDERWATER_DENSITY : this.hazeDensity;
    (this.scene.background as THREE.Color).copy(underwater ? UNDERWATER_COLOR : this.skyBackground);
  }

  start(): void {
    this.loop.start();
  }

  dispose(): void {
    this.loop.stop();
    this.glassPanel.dispose();
    this.detachResize();
    this.canvas.removeEventListener('wheel', this.handleWheel);
    this.canvas.removeEventListener('touchstart', this.handleTouchStart);
    this.canvas.removeEventListener('touchmove', this.handleTouchMove);
    this.canvas.removeEventListener('pointerdown', this.handlePointerDown);
    this.canvas.removeEventListener('pointermove', this.handlePointerMove);
    this.canvas.removeEventListener('pointerup', this.handlePointerUp);
    this.canvas.removeEventListener('pointercancel', this.handlePointerUp);
    this.rainOverlay.dispose();
    this.renderer.dispose();
  }

  private readonly handleWheel = (e: WheelEvent): void => {
    e.preventDefault();
    // Hide the cursor while scrolling; it comes back on the next mouse move.
    if (this.dragPointerId === null) this.canvas.classList.add('cursor-hidden');
    if (this.flying) return;
    this.targetScrollProgress += e.deltaY * 0.00004; // reduced scroll sensitivity
    this.targetScrollProgress = Math.max(0, Math.min(1, this.targetScrollProgress));
  };

  private readonly handlePointerDown = (e: PointerEvent): void => {
    // Touch input is reserved for scrolling along the path.
    if (e.pointerType === 'touch' || e.button !== 0) return;
    this.dragPointerId = e.pointerId;
    this.dragStartX = e.clientX;
    this.dragStartY = e.clientY;
    this.canvas.setPointerCapture(e.pointerId);
    this.canvas.classList.remove('cursor-hidden');
    this.canvas.classList.add('dragging');
  };

  private readonly handlePointerMove = (e: PointerEvent): void => {
    if (e.pointerType !== 'touch' && (e.movementX !== 0 || e.movementY !== 0)) {
      this.canvas.classList.remove('cursor-hidden');
    }
    if (e.pointerId !== this.dragPointerId) return;
    // "Grab" the scene: dragging right/down pulls the view right/down.
    const dx = e.clientX - this.dragStartX;
    const dy = e.clientY - this.dragStartY;
    this.targetLookYaw = THREE.MathUtils.clamp(dx * LOOK_SENSITIVITY, -LOOK_MAX_YAW, LOOK_MAX_YAW);
    this.targetLookPitch = THREE.MathUtils.clamp(dy * LOOK_SENSITIVITY, -LOOK_MAX_PITCH, LOOK_MAX_PITCH);
  };

  private readonly handlePointerUp = (e: PointerEvent): void => {
    if (e.pointerId !== this.dragPointerId) return;
    this.dragPointerId = null;
    if (this.canvas.hasPointerCapture(e.pointerId)) this.canvas.releasePointerCapture(e.pointerId);
    this.canvas.classList.remove('dragging');
    // Spring back to the path's framing.
    this.targetLookYaw = 0;
    this.targetLookPitch = 0;
  };

  private readonly handleTouchStart = (e: TouchEvent): void => {
    if (e.touches.length > 0) {
      this.lastTouchY = e.touches[0].clientY;
    }
  };

  private readonly handleTouchMove = (e: TouchEvent): void => {
    if (this.flying || e.touches.length === 0) return;
    const touchY = e.touches[0].clientY;
    const deltaY = this.lastTouchY - touchY;
    this.lastTouchY = touchY;

    // We use a slightly higher sensitivity for touch to make it feel responsive
    this.targetScrollProgress -= deltaY * 0.0005;
    this.targetScrollProgress = Math.max(0, Math.min(1, this.targetScrollProgress));

    if (e.cancelable) e.preventDefault();
  };
}
