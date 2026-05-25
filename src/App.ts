import * as THREE from 'three';

import { createRenderer, attachResizeHandler } from './core/Renderer';
import { createCamera } from './core/Camera';
import { Loop } from './core/Loop';
import { AssetLoader } from './utils/AssetLoader';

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
import { terrainData } from './data/terrain';


export class App {
  private readonly canvas: HTMLCanvasElement;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly assets = new AssetLoader();
  private readonly scene = new THREE.Scene();
  private readonly loop = new Loop();

  private readonly water: Water;
  private readonly rainOverlay: RainOverlay;

  private scrollProgress = 0;
  private targetScrollProgress = 0;
  private pathPositionsCurve: THREE.CatmullRomCurve3 | null = null;
  private pathLookAtsCurve: THREE.CatmullRomCurve3 | null = null;
  private pathUpsCurve: THREE.CatmullRomCurve3 | null = null;

  private readonly glassPanel: GlassPanel;
  private readonly fixedPanels: Map<string, GlassPanel> = new Map();
  private readonly panelTargetPositions: Map<string, THREE.Vector3> = new Map();
  private readonly panelTargetRotations: Map<string, THREE.Euler> = new Map();

  private flying = false;
  private wasUnderwater = true;
  private dropletTimer = 0;
  private lastTouchY = 0;
  private detachResize: () => void = () => { };

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.camera = createCamera();
    this.renderer = createRenderer(canvas);

    const skyColor = terrainData.skyColor ?? '#cce0ed';
    const fogDensity = terrainData.fogDensity ?? 0.006;

    this.scene.fog = new THREE.FogExp2(skyColor, fogDensity);

    for (const light of createLights()) this.scene.add(light);

    const savedDeltas = Object.keys(terrainData.sculptDeltas).length > 0 ? terrainData.sculptDeltas : undefined;
    const island = new Island(terrainData.seed, savedDeltas);
    this.scene.add(island.group);

    const sky = new Sky(this.camera, this.scene, this.renderer, skyColor);
    this.scene.add(sky.mesh);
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
        if (section.panelRotation) {
          panel.group.rotation.set(...section.panelRotation);
        }
      } else if (i === 0) {
        // Default for first stop if no position set yet
        panel.group.position.set(-18, 2, -5);
      } else {
        // Default position for other panels if not set, so they don't overlap too much
        panel.group.position.set(i * 5 - 10, 2, 0);
      }

      panel.group.visible = true;

      this.fixedPanels.set(section.id, panel);
      this.panelTargetPositions.set(section.id, panel.group.position.clone());
      this.panelTargetRotations.set(section.id, panel.group.rotation.clone());

      // Initial state: below ground, invisible, small, and rotated (except for the first panel)
      if (i > 0) {
        panel.group.position.y -= 3;
        panel.group.visible = false;
        panel.group.scale.setScalar(0.01);
        panel.group.rotation.y += Math.PI * 2;
      } else {
        panel.group.visible = true;
      }
    }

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
    // Keep the water on its own layer so the cube camera (which only renders
    // layer 0) does not see the water surface and cause self-reflection issues.
    this.water.mesh.layers.set(1);
    this.camera.layers.enable(1);
    this.scene.add(this.water.mesh);

    this.rainOverlay = new RainOverlay();

    const path = terrainData.cameraPath || [];
    if (path.length > 1) {
      this.pathPositionsCurve = new THREE.CatmullRomCurve3(path.map(p => new THREE.Vector3(...p.position)));
      this.pathLookAtsCurve = new THREE.CatmullRomCurve3(path.map(p => new THREE.Vector3(...p.lookAt)));

      this.pathUpsCurve = new THREE.CatmullRomCurve3(path.map(p => {
        const dummyCam = new THREE.PerspectiveCamera();
        dummyCam.position.set(...p.position);
        dummyCam.lookAt(new THREE.Vector3(...p.lookAt));
        dummyCam.rotateZ(p.roll ?? 0);
        return new THREE.Vector3(0, 1, 0).applyQuaternion(dummyCam.quaternion).normalize();
      }));

      const pos = this.pathPositionsCurve.getPoint(0);
      const lookAt = this.pathLookAtsCurve.getPoint(0);
      const up = this.pathUpsCurve.getPoint(0).normalize();
      this.camera.position.copy(pos);
      this.camera.lookAt(lookAt);
      this.camera.up.copy(up);
    }
    this.canvas.addEventListener('wheel', this.handleWheel, { passive: false });
    this.canvas.addEventListener('touchstart', this.handleTouchStart, { passive: true });
    this.canvas.addEventListener('touchmove', this.handleTouchMove, { passive: false });

    this.loop.add(sky);
    this.loop.add(this.water);
    this.loop.add(grass);
    this.loop.add(jake);
    this.loop.add(icosaedre);
    this.loop.add(qubit);

    this.loop.add({
      update: (dt: number) => {
        if (!this.flying && this.pathPositionsCurve && this.pathLookAtsCurve && this.pathUpsCurve) {
          this.scrollProgress = THREE.MathUtils.damp(this.scrollProgress, this.targetScrollProgress, 2, dt);
          const pos = this.pathPositionsCurve.getPoint(this.scrollProgress);
          const lookAt = this.pathLookAtsCurve.getPoint(this.scrollProgress);
          const up = this.pathUpsCurve.getPoint(this.scrollProgress).normalize();
          this.camera.position.copy(pos);
          this.camera.up.copy(up);
          this.camera.lookAt(lookAt);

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
            panel.group.scale.setScalar(THREE.MathUtils.lerp(0.001, 1, t));
            panel.group.rotation.y = targetRot.y + (1 - t) * Math.PI * 2;
            panel.group.visible = t > 0;
          }
        }

        const isUnderwater = this.camera.position.y < 0;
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

    this.loop.setRenderFn(() => {
      this.renderer.render(this.scene, this.camera);
      this.rainOverlay.render(this.renderer);
    });

    this.detachResize = attachResizeHandler(this.renderer, this.camera);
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
    this.rainOverlay.dispose();
    this.renderer.dispose();
  }

  private readonly handleWheel = (e: WheelEvent): void => {
    e.preventDefault();
    if (this.flying) return;
    this.targetScrollProgress -= e.deltaY * 0.00004; // reduced scroll sensitivity
    this.targetScrollProgress = Math.max(0, Math.min(1, this.targetScrollProgress));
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
