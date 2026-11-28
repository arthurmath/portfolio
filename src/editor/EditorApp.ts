import * as THREE from 'three';

import { createRenderer, attachResizeHandler } from '../core/Renderer';
import { createCamera, ISLAND_CENTER } from '../core/Camera';
import { Loop } from '../core/Loop';
import { AssetLoader } from '../utils/AssetLoader';

import { createLights } from '../world/Lights';
import { Sky } from '../world/Sky';
import { Island } from '../world/Island';
import { Water } from '../world/Water';
import { Grass } from '../world/Grass';
import { Jake } from '../world/Jake';
import { Icosaedre } from '../world/Icosahedron';
import { Qubit } from '../world/Qubit';
import { GlassPanel } from '../world/GlassPanel';

import { DragPanControls } from './DragPanControls';
import { TerrainBrush } from './TerrainBrush';
import { ObjectPlacer } from './ObjectPlacer';
import { SpecialObjectMover } from './SpecialObjectMover';
import { CameraPathMover } from './CameraPathMover';
import { PanelMover } from './PanelMover';

import { stops as stopsData } from '../data/stops';
import { terrainData } from '../data/terrain';
import type { Section } from '../types';
import type { PlacedObject } from '../data/terrain';

export type EditorMode = 'view' | 'sculpt' | 'objects' | 'panels' | 'water' | 'environment' | 'special' | 'camerapath';

export class EditorApp {
  private readonly canvas: HTMLCanvasElement;
  private readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera: THREE.PerspectiveCamera;
  private readonly loop = new Loop();
  readonly assets = new AssetLoader();

  readonly island: Island;
  private grass: Grass;
  readonly water: Water;
  readonly sky: Sky;
  readonly glassPanels: Map<string, GlassPanel> = new Map();
  readonly jake: Jake;
  readonly icosahedron: Icosaedre;
  readonly qubit: Qubit;

  private readonly controls: DragPanControls;
  readonly brush: TerrainBrush;
  readonly placer: ObjectPlacer;
  readonly specialMover: SpecialObjectMover;
  readonly pathMover: CameraPathMover;
  readonly paneller: PanelMover;

  private _mode: EditorMode = 'view';
  onModeChange?: (mode: EditorMode) => void;

  private detachResize: () => void = () => { };

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.camera = createCamera();
    this.renderer = createRenderer(canvas);

    // this.scene.fog = new THREE.FogExp2('#60d8e8', 0.02);

    this.sky = new Sky(this.camera, this.scene, this.renderer, terrainData.skyColor);
    this.scene.add(this.sky.mesh);
    this.loop.add(this.sky);

    if (terrainData.fogDensity) {
      this.scene.fog = new THREE.FogExp2(terrainData.skyColor ?? '#ffffff', terrainData.fogDensity);
    }

    for (const light of createLights()) this.scene.add(light);

    this.island = new Island(
      terrainData.seed,
      Object.keys(terrainData.sculptDeltas).length > 0 ? terrainData.sculptDeltas : undefined,
    );
    this.scene.add(this.island.group);

    this.grass = new Grass(this.island);
    this.scene.add(this.grass.mesh);

    this.jake = new Jake();
    if (terrainData.jake) {
      this.jake.group.position.set(...terrainData.jake.position);
      this.jake.group.rotation.y = terrainData.jake.rotationY;
      this.jake.group.scale.setScalar(terrainData.jake.scale ?? 1);
    } else {
      const jakeX = 3;
      const jakeZ = 5;
      const jakeY = this.island.getElevationAt(jakeX, jakeZ);
      this.jake.group.position.set(jakeX, jakeY, jakeZ);
    }
    this.scene.add(this.jake.group);
    this.loop.add(this.jake);

    this.icosahedron = new Icosaedre();
    if (terrainData.icosahedron) {
      this.icosahedron.group.position.set(...terrainData.icosahedron.position);
      this.icosahedron.group.rotation.y = terrainData.icosahedron.rotationY;
      this.icosahedron.group.scale.setScalar(terrainData.icosahedron.scale ?? 1);
    } else {
      const icX = 0;
      const icZ = 6;
      const icY = this.island.getElevationAt(icX, icZ) + 1;
      this.icosahedron.group.position.set(icX, icY, icZ);
    }
    this.scene.add(this.icosahedron.group);
    this.loop.add(this.icosahedron);

    this.qubit = new Qubit(terrainData.qubit?.scale ?? 1);
    if (terrainData.qubit) {
      this.qubit.group.position.set(...terrainData.qubit.position);
      this.qubit.group.rotation.y = terrainData.qubit.rotationY;
    } else {
      const qX = -3;
      const qZ = 5;
      const qY = this.island.getElevationAt(qX, qZ) + 1;
      this.qubit.group.position.set(qX, qY, qZ);
    }
    this.scene.add(this.qubit.group);
    this.loop.add(this.qubit);

    this.water = new Water(terrainData.water);
    this.water.setEnvironmentMap(this.sky.environmentMap);
    this.water.setShoreMap(this.island.createShoreDistanceTexture(56), 56);
    this.water.mesh.layers.set(1);
    this.camera.layers.enable(1);
    this.scene.add(this.water.mesh);

    // const pipeGeo = new THREE.CylinderGeometry(10, 10, 20, 32, 1, true);
    // const pipeMat = new THREE.MeshStandardMaterial({ color: 0x00008b, side: THREE.DoubleSide });
    // const pipe = new THREE.Mesh(pipeGeo, pipeMat);
    // pipe.position.set(-40, -10, 0);
    // this.scene.add(pipe);

    // Deep-copy stop positions so the editor can mutate them
    const editableStops: Section[] = stopsData.map((s) => ({
      ...s,
      position: [...s.position] as [number, number, number],
    }));

    // Create glass panels for each stop
    for (let i = 0; i < editableStops.length; i++) {
      const section = editableStops[i];
      const panel = new GlassPanel(this.scene);
      panel.setEnvironmentMap(this.sky.environmentMap);
      panel.updateContent(section);
      this.glassPanels.set(section.id, panel);

      if (section.panelPosition) {
        panel.group.position.set(...section.panelPosition);
        if (section.panelRotation) {
          panel.group.rotation.set(...section.panelRotation);
        }
      } else if (i === 0) {
        panel.group.position.set(-18, 2, -5);
      } else {
        panel.group.position.set(i * 5 - 10, 2, 0);
      }
      panel.group.visible = true;
    }

    if (terrainData.glassPanel) {
      const gp = terrainData.glassPanel;
      GlassPanel.setGlassColor(gp.color);
      GlassPanel.setGlassOpacity(gp.opacity);
      GlassPanel.setGlassRoughness(gp.roughness);
      GlassPanel.setGlassMetalness(gp.metalness);
      GlassPanel.setGlassReflectivity(gp.reflectivity);
    }

    // Start in view mode. Right-click rotates everywhere.
    this.controls = new DragPanControls(this.camera, this.canvas, {
      pivot: new THREE.Vector3(ISLAND_CENTER[0], ISLAND_CENTER[1], ISLAND_CENTER[2]),
      panLimit: Infinity,
      minDistance: 0.01,
      maxDistance: Infinity,
      rotateButton: 2,
    });

    this.brush = new TerrainBrush(this.camera, this.canvas, this.island, this.scene);
    // this.brush.onStroke = () => this.stopsObj.updateElevations(this.island); // No longer needed

    this.placer = new ObjectPlacer(
      this.camera, this.canvas, this.island, this.scene, this.assets,
      terrainData.objects,
    );

    this.specialMover = new SpecialObjectMover(
      this.camera, this.canvas, this.island, this.scene,
      this.jake, this.icosahedron, this.qubit,
    );

    if (terrainData.jake?.heightOffset !== undefined) {
      this.specialMover.setHeightOffset('jake', terrainData.jake.heightOffset);
    }
    if (terrainData.icosahedron?.heightOffset !== undefined) {
      this.specialMover.setHeightOffset('icosahedron', terrainData.icosahedron.heightOffset);
    }
    if (terrainData.qubit?.heightOffset !== undefined) {
      this.specialMover.setHeightOffset('qubit', terrainData.qubit.heightOffset);
    }

    this.pathMover = new CameraPathMover(
      this.camera, this.canvas, this.scene,
      terrainData.cameraPath || []
    );

    this.paneller = new PanelMover(
      this.camera, this.canvas, this.scene,
      this.glassPanels, editableStops,
    );

    this.loop.add(this.controls);
    this.loop.add(this.water);
    this.loop.add(this.grass);
    this.loop.add({
      update: () => {
        if (this.paneller.isDragging()) {
          this.controls.enabled = false;
        } else {
          this.controls.enabled = true;
        }
      }
    });
    this.loop.setRenderFn(() => this.renderer.render(this.scene, this.camera));

    this.detachResize = attachResizeHandler(this.renderer, this.camera);
    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  // ─── Mode ───────────────────────────────────────────────────────────────────

  get mode(): EditorMode { return this._mode; }

  setMode(mode: EditorMode): void {
    this.brush.setActive(false);
    this.placer.setActive(false);
    this.paneller.setActive(false);
    this.specialMover.setActive(false);
    this.pathMover.setActive(false);

    // All panels are always visible now.
    this.glassPanels.forEach((panel) => {
      panel.group.visible = true;
    });

    this._mode = mode;

    switch (mode) {
      case 'sculpt': this.brush.setActive(true); break;
      case 'objects': this.placer.setActive(true); break;
      case 'panels': this.paneller.setActive(true); break;
      case 'special': this.specialMover.setActive(true); break;
      case 'camerapath': this.pathMover.setActive(true); break;
    }

    this.onModeChange?.(mode);
  }

  // ─── Grass rebuild ──────────────────────────────────────────────────────────

  rebuildGrass(): void {
    this.loop.remove(this.grass);
    this.scene.remove(this.grass.mesh);
    this.grass.mesh.geometry.dispose();

    this.grass = new Grass(this.island);
    this.scene.add(this.grass.mesh);
    this.loop.add(this.grass);
  }

  // ─── Save / Export ──────────────────────────────────────────────────────────

  private exportWaterData() {
    const u = this.water.mat.uniforms;
    return {
      resolution: this.water.resolution,
      opacity: u.uOpacity.value,
      wavesAmplitude: u.uWavesAmplitude.value,
      wavesFrequency: u.uWavesFrequency.value,
      wavesPersistence: u.uWavesPersistence.value,
      wavesLacunarity: u.uWavesLacunarity.value,
      wavesIterations: u.uWavesIterations.value,
      wavesSpeed: u.uWavesSpeed.value,
      troughColor: '#' + u.uTroughColor.value.getHexString(),
      surfaceColor: '#' + u.uSurfaceColor.value.getHexString(),
      peakColor: '#' + u.uPeakColor.value.getHexString(),
      peakThreshold: u.uPeakThreshold.value,
      troughThreshold: u.uTroughThreshold.value,
      fresnelScale: u.uFresnelScale.value,
      fresnelPower: u.uFresnelPower.value,
    };
  }

  /** Generate the terrain.ts source code from current state. */
  generateTerrainTS(): string {
    const deltas = this.island.exportSculptDeltas();
    const objects: PlacedObject[] = this.placer.getObjects();
    const skyColor = '#' + (this.scene.background as THREE.Color).getHexString();
    const fogDensity = (this.scene.fog as THREE.FogExp2)?.density ?? 0;
    const panLimit = this.controls.panLimit;

    return [
      `import type { Vec3 } from '../types';`,
      ``,
      `export interface PlacedObject {`,
      `  id: string;`,
      `  modelPath: string;`,
      `  position: Vec3;`,
      `  rotationY: number;`,
      `  scale: number;`,
      `  heightOffset?: number;`,
      `}`,
      ``,
      `export interface TerrainData {`,
      `  seed: number;`,
      `  sculptDeltas: Record<number, number>;`,
      `  objects: PlacedObject[];`,
      `  jake?: {`,
      `    position: Vec3;`,
      `    rotationY: number;`,
      `    scale: number;`,
      `    heightOffset?: number;`,
      `  };`,
      `  icosahedron?: {`,
      `    position: Vec3;`,
      `    rotationY: number;`,
      `    scale: number;`,
      `    heightOffset?: number;`,
      `  };`,
      `  qubit?: {`,
      `    position: Vec3;`,
      `    rotationY: number;`,
      `    scale: number;`,
      `    heightOffset?: number;`,
      `  };`,
      `  water?: {`,
      `    resolution: number;`,
      `    opacity: number;`,
      `    wavesAmplitude: number;`,
      `    wavesFrequency: number;`,
      `    wavesPersistence: number;`,
      `    wavesLacunarity: number;`,
      `    wavesIterations: number;`,
      `    wavesSpeed: number;`,
      `    troughColor: string;`,
      `    surfaceColor: string;`,
      `    peakColor: string;`,
      `    peakThreshold: number;`,
      `    troughThreshold: number;`,
      `    fresnelScale: number;`,
      `    fresnelPower: number;`,
      `  };`,
      `  cameraPath?: {`,
      `    position: Vec3;`,
      `    lookAt: Vec3;`,
      `    roll?: number;`,
      `  }[];`,
      `  skyColor?: string;`,
      `  fogDensity?: number;`,
      `  panLimit?: number;`,
      `  glassPanel?: {`,
      `    color: string;`,
      `    opacity: number;`,
      `    roughness: number;`,
      `    metalness: number;`,
      `    reflectivity: number;`,
      `  };`,
      `}`,
      ``,
      `export const terrainData: TerrainData = {`,
      `  seed: ${terrainData.seed},`,
      `  sculptDeltas: ${JSON.stringify(deltas, null, 2)},`,
      `  objects: ${JSON.stringify(objects, null, 2)},`,
      `  jake: ${JSON.stringify({
        position: this.jake.group.position.toArray(),
        rotationY: this.jake.group.rotation.y,
        scale: this.jake.group.scale.x,
        heightOffset: this.specialMover.heightOffsets['jake'],
      }, null, 2)},`,
      `  icosahedron: ${JSON.stringify({
        position: this.icosahedron.group.position.toArray(),
        rotationY: this.icosahedron.group.rotation.y,
        scale: this.icosahedron.group.scale.x,
        heightOffset: this.specialMover.heightOffsets['icosahedron'],
      }, null, 2)},`,
      `  qubit: ${JSON.stringify({
        position: this.qubit.group.position.toArray(),
        rotationY: this.qubit.group.rotation.y,
        scale: this.qubit.group.scale.x,
        heightOffset: this.specialMover.heightOffsets['qubit'],
      }, null, 2)},`,
      `  water: ${JSON.stringify(this.exportWaterData(), null, 2)},`,
      `  cameraPath: ${JSON.stringify(this.pathMover.getPoints(), null, 2)},`,
      `  skyColor: ${JSON.stringify(skyColor)},`,
      `  fogDensity: ${fogDensity},`,
      `  panLimit: ${panLimit},`,
      `  glassPanel: ${JSON.stringify(GlassPanel.getGlassParams() ?? { color: '#9ab8cc', opacity: 0.55, roughness: 0.12, metalness: 0.05, reflectivity: 0.6 }, null, 2)},`,
      `};`,
    ].join('\n');
  }

  /** Generate the stops.ts source code from current state. */
  generateStopsTS(): string {
    const data = this.paneller.getSections();
    return [
      `import type { Section } from '../types';`,
      ``,
      `export const stops: Section[] = ${JSON.stringify(data, null, 2)};`,
    ].join('\n');
  }

  /** POST both files to Vite's /api/save endpoint so HMR reloads them. */
  async saveToFiles(): Promise<void> {
    const res = await fetch('/api/save', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        terrain: this.generateTerrainTS(),
        stops: this.generateStopsTS(),
      }),
    });
    if (!res.ok) throw new Error(await res.text());
  }

  // ─── Lifecycle ───────────────────────────────────────────────────────────────

  start(): void { this.loop.start(); }

  dispose(): void {
    this.loop.stop();
    this.controls.dispose();
    this.brush.dispose();
    this.placer.dispose();
    this.paneller.dispose();
    this.specialMover.dispose();
    this.pathMover.dispose();
    this.detachResize();
    this.renderer.dispose();
  }
}
