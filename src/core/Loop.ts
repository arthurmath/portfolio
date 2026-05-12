import * as THREE from 'three';
import type { Updatable } from '../types';

export class Loop {
  private readonly timer = new THREE.Timer();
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
    
    const tick = (timestamp: number) => {
      this.timer.update(timestamp);
      const delta = this.timer.getDelta();
      const elapsed = this.timer.getElapsed();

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
  }
}
