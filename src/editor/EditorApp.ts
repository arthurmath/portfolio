import * as THREE from 'three';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';

import { createRenderer, attachResizeHandler } from '../core/Renderer';
import { createCamera, ISLAND_CENTER } from '../core/Camera';
import { Loop } from '../core/Loop';
import { AssetLoader } from '../utils/AssetLoader';

import { createLights } from '../world/Lights';
import { Island } from '../world/Island';
import { Water } from '../world/Water';
import { Grass } from '../world/Grass';
import { Stops } from '../world/Stops';

import { DragPanControls } from '../controls/DragPanControls';
import { TerrainBrush } from './TerrainBrush';
import { ObjectPlacer } from './ObjectPlacer';
import { StopMover } from './StopMover';

import { stops as stopsData } from '../data/stops';
import { terrainData } from '../data/terrain';
import type { Section } from '../types';
import type { PlacedObject } from '../data/terrain';

export type EditorMode = 'view' | 'sculpt' | 'objects' | 'stops';

export class EditorApp {
  private readonly canvas: HTMLCanvasElement;
  private readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera: THREE.PerspectiveCamera;
  private readonly loop = new Loop();
  readonly assets = new AssetLoader();

  readonly island: Island;
  private grass: Grass;
  private readonly water: Water;
  readonly stopsObj: Stops;

  private readonly controls: DragPanControls;
  readonly brush: TerrainBrush;
  readonly placer: ObjectPlacer;
  readonly stopper: StopMover;

  private _mode: EditorMode = 'view';
  onModeChange?: (mode: EditorMode) => void;

  private detachResize: () => void = () => { };

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.camera = createCamera();
    this.renderer = createRenderer(canvas);

    this.scene.fog = new THREE.FogExp2('#60d8e8', 0.02);

    new HDRLoader().load('/images/background.hdr', (texture) => {
      texture.mapping = THREE.EquirectangularReflectionMapping;
      this.scene.background = texture;
      this.scene.environment = texture;
    });

    for (const light of createLights()) this.scene.add(light);

    this.island = new Island(
      terrainData.seed,
      Object.keys(terrainData.sculptDeltas).length > 0 ? terrainData.sculptDeltas : undefined,
    );
    this.scene.add(this.island.group);

    this.grass = new Grass(this.island);
    this.scene.add(this.grass.mesh);

    this.water = new Water();
    this.scene.add(this.water.mesh);

    // Deep-copy stop positions so the editor can mutate them
    const editableStops: Section[] = stopsData.map((s) => ({
      ...s,
      position: [...s.position] as [number, number, number],
    }));

    this.stopsObj = new Stops(editableStops, this.assets, this.island);
    this.scene.add(this.stopsObj.group);

    // Start in view mode (left-click rotates). Tool modes switch to right-click.
    this.controls = new DragPanControls(this.camera, this.canvas, {
      pivot: new THREE.Vector3(ISLAND_CENTER[0], ISLAND_CENTER[1], ISLAND_CENTER[2]),
      panLimit: 14,
      rotateButton: 0,
    });

    this.brush = new TerrainBrush(this.camera, this.canvas, this.island, this.scene);
    this.brush.onStroke = () => this.stopsObj.updateElevations(this.island);

    this.placer = new ObjectPlacer(
      this.camera, this.canvas, this.island, this.scene, this.assets,
      terrainData.objects,
    );

    this.stopper = new StopMover(
      this.camera, this.canvas, this.island, this.scene,
      this.stopsObj, editableStops,
    );

    this.loop.add(this.controls);
    this.loop.add(this.water);
    this.loop.add(this.grass);
    this.loop.add(this.stopsObj);
    this.loop.setRenderFn(() => this.renderer.render(this.scene, this.camera));

    this.detachResize = attachResizeHandler(this.renderer, this.camera);
    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  // ─── Mode ───────────────────────────────────────────────────────────────────

  get mode(): EditorMode { return this._mode; }

  setMode(mode: EditorMode): void {
    this.brush.setActive(false);
    this.placer.setActive(false);
    this.stopper.setActive(false);

    this._mode = mode;

    // In View mode restore left-click rotation; in tool modes free left-click for the tool.
    this.controls.rotateButton = mode === 'view' ? 0 : 2;

    switch (mode) {
      case 'sculpt': this.brush.setActive(true); break;
      case 'objects': this.placer.setActive(true); break;
      case 'stops': this.stopper.setActive(true); break;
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

  /** Generate the terrain.ts source code from current state. */
  generateTerrainTS(): string {
    const deltas = this.island.exportSculptDeltas();
    const objects: PlacedObject[] = this.placer.getObjects();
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
      `}`,
      ``,
      `export const terrainData: TerrainData = {`,
      `  seed: ${terrainData.seed},`,
      `  sculptDeltas: ${JSON.stringify(deltas, null, 2)},`,
      `  objects: ${JSON.stringify(objects, null, 2)},`,
      `};`,
    ].join('\n');
  }

  /** Generate the stops.ts source code from current state. */
  generateStopsTS(): string {
    const data = this.stopper.getStops();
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
    this.stopper.dispose();
    this.detachResize();
    this.renderer.dispose();
  }
}
