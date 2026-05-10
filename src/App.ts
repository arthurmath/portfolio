import * as THREE from 'three';
import gsap from 'gsap';
// import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';

import { createRenderer, attachResizeHandler } from './core/Renderer';
import { createCamera, ISLAND_CENTER, HOME_POS } from './core/Camera';
import { Loop } from './core/Loop';
import { AssetLoader } from './utils/AssetLoader';

import { createLights } from './world/Lights';
import { Sky } from './world/Sky';
import { Island } from './world/Island';
import { Water } from './world/Water';
import { Grass } from './world/Grass';
import { Stops } from './world/Stops';
import { WorldObjects } from './world/WorldObjects';

import { DragPanControls } from './controls/DragPanControls';
import { Picker } from './controls/Picker';

import { Popup } from './ui/Popup';
import { stops } from './data/stops';
import { terrainData } from './data/terrain';
import type { Section } from './types';

const FLY_IN_DURATION = 1.2;
const FLY_OUT_DURATION = 1.0;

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

  private readonly homePos: THREE.Vector3;
  private flying = false;
  private detachResize: () => void = () => { };

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.camera = createCamera();
    this.renderer = createRenderer(canvas);
    this.homePos = new THREE.Vector3(HOME_POS[0], HOME_POS[1], HOME_POS[2]);

    // Horizon haze colour — must match uHorizonColor in the water shader and the
    // sky background so the water edge dissolves seamlessly into the skybox.
    const HORIZON_COLOR = '#cce0ed';

    this.scene.fog = new THREE.FogExp2(HORIZON_COLOR, 0.006);

    // new HDRLoader().load('/images/background.hdr', (texture) => {
    //   texture.mapping = THREE.EquirectangularReflectionMapping;
    //   this.scene.background = texture;
    //   this.scene.environment = texture;
    //   this.scene.backgroundIntensity = 0.1;
    //   this.water.setEnvironmentMap(texture);
    // });

    const sky = new Sky(this.camera, this.scene, this.renderer, HORIZON_COLOR);
    this.scene.add(sky.mesh);
    this.loop.add(sky);

    for (const light of createLights()) this.scene.add(light);

    const savedDeltas = Object.keys(terrainData.sculptDeltas).length > 0
      ? terrainData.sculptDeltas
      : undefined;
    const island = new Island(terrainData.seed, savedDeltas);
    this.scene.add(island.group);

    const grass = new Grass(island);
    this.scene.add(grass.mesh);

    this.water = new Water({ horizonColor: HORIZON_COLOR });
    this.water.setEnvironmentMap(sky.environmentMap);
    // Keep the water on its own layer so the cube camera (which only renders
    // layer 0) does not see the water surface and cause self-reflection issues.
    this.water.mesh.layers.set(1);
    this.camera.layers.enable(1);
    this.scene.add(this.water.mesh);

    const worldObjects = new WorldObjects(terrainData.objects, this.assets);
    this.scene.add(worldObjects.group);

    this.stops = new Stops(stops, this.assets, island);
    this.scene.add(this.stops.group);

    this.controls = new DragPanControls(this.camera, this.canvas, {
      pivot: new THREE.Vector3(ISLAND_CENTER[0], ISLAND_CENTER[1], ISLAND_CENTER[2]),
      panLimit: 8,
    });

    this.picker = new Picker(this.camera, this.canvas);
    this.picker.setTargets(this.stops.pickables);
    this.picker.onClick = this.handleStopClicked;

    this.popup = new Popup();
    this.popup.onClose = this.handlePopupClosed;

    this.loop.add(this.controls);
    this.loop.add(this.water);
    this.loop.add(grass);
    this.loop.add(this.stops);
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
    this.flying = true;
    gsap.killTweensOf(this.camera.position);
    gsap.to(this.camera.position, {
      x: this.homePos.x,
      y: this.homePos.y,
      z: this.homePos.z,
      duration: FLY_OUT_DURATION,
      ease: 'power2.inOut',
      onComplete: () => {
        this.controls.syncFromCamera();
        this.controls.enabled = true;
        this.flying = false;
      },
    });
  };
}
