import * as THREE from 'three';
import gsap from 'gsap';
import GUI from 'lil-gui';

import { createRenderer, attachResizeHandler } from './core/Renderer';
import { createCamera, ISLAND_CENTER, HOME_POS } from './core/Camera';
import { Loop } from './core/Loop';
import { AssetLoader } from './core/AssetLoader';

import { Sky, SKY_STOP_POSITIONS } from './world/Sky';
import { createLights } from './world/Lights';
import { Island } from './world/Island';
import { Water } from './world/Water';
import { Stops } from './world/Stops';

import { DragPanControls } from './controls/DragPanControls';
import { Picker } from './controls/Picker';

import { Popup } from './ui/Popup';
import { sections } from './data/sections';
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
  private detachResize: () => void = () => {};
  private readonly gui: GUI;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.camera = createCamera();
    this.renderer = createRenderer(canvas);
    this.homePos = new THREE.Vector3(HOME_POS[0], HOME_POS[1], HOME_POS[2]);

    const sky = new Sky();
    this.scene.add(sky.mesh);

    const skyParams: Record<string, string> = {};
    for (let i = 0; i < SKY_STOP_POSITIONS.length; i++) {
      skyParams[`c${i}`] = sky.colors[i]!;
    }

    this.gui = new GUI({ title: 'Scene' });
    const skyFolder = this.gui.addFolder('Sky gradient');
    for (let i = 0; i < SKY_STOP_POSITIONS.length; i++) {
      const pos = SKY_STOP_POSITIONS[i];
      const key = `c${i}`;
      skyFolder
        .addColor(skyParams, key)
        .name(`stop ${pos}`)
        .onChange((value: string) => sky.setColorAt(i, value));
    }
    skyFolder.add(
      {
        reset: () => {
          sky.resetColors();
          for (let j = 0; j < SKY_STOP_POSITIONS.length; j++) {
            skyParams[`c${j}`] = sky.colors[j]!;
          }
          skyFolder.controllersRecursive().forEach((c) => c.updateDisplay());
        },
      },
      'reset',
    );

    for (const light of createLights()) this.scene.add(light);

    const island = new Island();
    this.scene.add(island.group);

    this.water = new Water();
    this.scene.add(this.water.mesh);

    this.stops = new Stops(sections, this.assets, island);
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
    this.gui.destroy();
    this.detachResize();
    gsap.killTweensOf(this.camera.position);
    this.renderer.dispose();
  }

  private readonly handleStopClicked = (id: string): void => {
    if (this.flying) return;
    const section: Section | undefined = sections.find((s) => s.id === id);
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
