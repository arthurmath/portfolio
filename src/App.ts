import * as THREE from 'three';
import gsap from 'gsap';

import { createRenderer, attachResizeHandler } from './core/Renderer';
import { createCamera, ISLAND_CENTER } from './core/Camera';
import { Loop } from './core/Loop';
import { AssetLoader } from './utils/AssetLoader';

import { createLights } from './world/Lights';
import { Sky } from './world/Sky';
import { Island } from './world/Island';
import { Water } from './world/Water';
import { Grass } from './world/Grass';
import { Jake } from './world/Jake';
import { Stops } from './world/Stops';
import { WorldObjects } from './world/WorldObjects';
import { Icosaedre } from './world/Icosahedron';

import { DragPanControls } from './controls/DragPanControls';
import { Picker } from './controls/Picker';

import { Popup } from './ui/Popup';
import { stops } from './data/stops';
import { terrainData } from './data/terrain';
import type { Section } from './types';

const FLY_IN_DURATION = 1.2;

export class App {
  private readonly canvas: HTMLCanvasElement;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera: THREE.PerspectiveCamera;
  private readonly loop = new Loop();
  private readonly assets = new AssetLoader();

  private readonly water: Water;
  private readonly stops: Stops;

  private readonly controls: DragPanControls;
  private readonly picker: Picker;
  private readonly popup: Popup;

  private flying = false;
  private detachResize: () => void = () => { };

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.camera = createCamera();
    this.renderer = createRenderer(canvas);

    const skyColor = terrainData.skyColor ?? '#cce0ed';
    const fogDensity = terrainData.fogDensity ?? 0.006;

    this.scene.fog = new THREE.FogExp2(skyColor, fogDensity);

    for (const light of createLights()) this.scene.add(light);

    const savedDeltas = Object.keys(terrainData.sculptDeltas).length > 0
      ? terrainData.sculptDeltas
      : undefined;
    const island = new Island(terrainData.seed, savedDeltas);
    this.scene.add(island.group);

    const sky = new Sky(this.camera, this.scene, this.renderer, skyColor);
    this.scene.add(sky.mesh);

    const grass = new Grass(island);
    this.scene.add(grass.mesh);

    const worldObjects = new WorldObjects(terrainData.objects, this.assets);
    this.scene.add(worldObjects.group);

    this.stops = new Stops(stops, this.assets, island);
    this.scene.add(this.stops.group);

    const jake = new Jake();
    if (terrainData.jake) {
      jake.group.position.set(...terrainData.jake.position);
      jake.group.rotation.y = terrainData.jake.rotationY;
      jake.group.scale.setScalar(terrainData.jake.scale ?? 1);
    } else {
      const jakeX = 3;
      const jakeZ = 5;
      const jakeY = island.getElevationAt(jakeX, jakeZ);
      jake.group.position.set(jakeX, jakeY, jakeZ);
    }
    this.scene.add(jake.group);

    const icosaedre = new Icosaedre();
    if (terrainData.icosahedron) {
      icosaedre.group.position.set(...terrainData.icosahedron.position);
      icosaedre.group.rotation.y = terrainData.icosahedron.rotationY;
      icosaedre.group.scale.setScalar(terrainData.icosahedron.scale ?? 1);
    } else {
      const icosaedreX = 0;
      const icosaedreZ = 6;
      const icosaedreY = island.getElevationAt(icosaedreX, icosaedreZ) + 1;
      icosaedre.group.position.set(icosaedreX, icosaedreY, icosaedreZ);
    }
    this.scene.add(icosaedre.group);

    this.water = new Water({ ...terrainData.water, horizonColor: skyColor });
    this.water.setEnvironmentMap(sky.environmentMap);
    // Keep the water on its own layer so the cube camera (which only renders
    // layer 0) does not see the water surface and cause self-reflection issues.
    this.water.mesh.layers.set(1);
    this.camera.layers.enable(1);
    this.scene.add(this.water.mesh);

    this.controls = new DragPanControls(this.camera, this.canvas, {
      pivot: new THREE.Vector3(ISLAND_CENTER[0], ISLAND_CENTER[1], ISLAND_CENTER[2]),
      panLimit: terrainData.panLimit ?? 8,
    });

    this.picker = new Picker(this.camera, this.canvas);
    this.picker.setTargets(this.stops.pickables);
    this.picker.onClick = this.handleStopClicked;

    this.popup = new Popup();
    this.popup.onClose = this.handlePopupClosed;

    this.loop.add(sky);
    this.loop.add(this.controls);
    this.loop.add(this.water);
    this.loop.add(grass);
    this.loop.add(jake);
    this.loop.add(this.stops);
    this.loop.add(icosaedre);
    this.loop.setRenderFn(() => this.renderer.render(this.scene, this.camera));

    this.detachResize = attachResizeHandler(this.renderer, this.camera);
  }

  start(): void {
    this.loop.start();
  }

  dispose(): void {
    this.loop.stop();
    this.controls.dispose();
    this.picker.dispose();
    this.popup.dispose();
    this.detachResize();
    gsap.killTweensOf(this.camera.position);
    this.renderer.dispose();
  }

  private readonly handleStopClicked = (id: string): void => {
    if (this.flying) return;
    const section: Section | undefined = stops.find((s) => s.id === id);
    if (!section) return;

    this.flying = true;
    this.controls.enabled = false;
    gsap.killTweensOf(this.camera.position);
    gsap.to(this.camera.position, {
      x: section.focusPos[0],
      y: section.focusPos[1],
      z: section.focusPos[2],
      duration: FLY_IN_DURATION,
      ease: 'power2.inOut',
      onComplete: () => {
        this.flying = false;
        this.popup.open(section);
      },
    });
  };

  private readonly handlePopupClosed = (): void => {
    if (this.flying) return;
    this.controls.syncFromCamera();
    this.controls.enabled = true;
  };
}
