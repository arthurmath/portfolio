import * as THREE from 'three';
import type { Updatable } from '../types';

export class Loop {
  private readonly clock = new THREE.Clock(false);
  private readonly updatables = new Set<Updatable>();
  private rafId: number | null = null;
  private renderFn: ((delta: number, elapsed: number) => void) | null = null;

  setRenderFn(fn: (delta: number, elapsed: number) => void) {
    this.renderFn = fn;
  }

  add(updatable: Updatable) {
    this.updatables.add(updatable);
  }

  remove(updatable: Updatable) {
    this.updatables.delete(updatable);
  }

  start() {
    if (this.rafId !== null) return;
    this.clock.start();
    const tick = () => {
      const delta = this.clock.getDelta();
      const elapsed = this.clock.elapsedTime;
      for (const u of this.updatables) {
        u.update(delta, elapsed);
      }
      this.renderFn?.(delta, elapsed);
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  stop() {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.clock.stop();
  }
}
