import * as THREE from 'three';

/**
 * Seamlessly tiling surface-detail texture, generated once on the CPU:
 *   R, G = slope (d/du, d/dv) of a rocky fBm height field, remapped to 0..1
 *   B    = that height field (0..1) — cavities / albedo variation
 *   A    = thin crack network (1 = crack)
 * Tiling comes from gradient noise whose lattice wraps at each octave's period.
 */
export function createDetailTexture(size = 256, seed = 7): THREE.DataTexture {
  const perm = new Uint8Array(512);
  {
    const p = new Uint8Array(256);
    for (let i = 0; i < 256; i++) p[i] = i;
    let s = seed;
    for (let i = 255; i > 0; i--) {
      s = (s * 16807) % 2147483647;
      const j = s % (i + 1);
      [p[i], p[j]] = [p[j], p[i]];
    }
    for (let i = 0; i < 512; i++) perm[i] = p[i & 255];
  }
  const gx = new Float32Array(256);
  const gy = new Float32Array(256);
  for (let i = 0; i < 256; i++) {
    const a = (perm[i] / 256) * Math.PI * 2 + i;
    gx[i] = Math.cos(a);
    gy[i] = Math.sin(a);
  }

  const fade = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);
  /** Gradient noise in -1..1 whose lattice repeats every `period` cells. */
  const noise = (x: number, y: number, period: number, salt: number): number => {
    const x0 = Math.floor(x), y0 = Math.floor(y);
    const fx = x - x0, fy = y - y0;
    const corner = (cx: number, cy: number, dx: number, dy: number) => {
      const ix = ((cx % period) + period) % period;
      const iy = ((cy % period) + period) % period;
      const h = perm[perm[(ix + salt) & 255] + iy & 511];
      return gx[h] * dx + gy[h] * dy;
    };
    const n00 = corner(x0, y0, fx, fy);
    const n10 = corner(x0 + 1, y0, fx - 1, fy);
    const n01 = corner(x0, y0 + 1, fx, fy - 1);
    const n11 = corner(x0 + 1, y0 + 1, fx - 1, fy - 1);
    const u = fade(fx), v = fade(fy);
    return ((n00 * (1 - u) + n10 * u) * (1 - v) + (n01 * (1 - u) + n11 * u) * v) * 1.414;
  };

  const n = size * size;
  const height = new Float32Array(n);
  const crack = new Float32Array(n);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size, v = y / size;
      // Rocky fBm: a slightly ridged base plus finer grain.
      let h = 0, amp = 1, period = 4;
      for (let o = 0; o < 6; o++) {
        const nv = noise(u * period, v * period, period, o * 31);
        h += (o < 2 ? 1 - Math.abs(nv) * 1.6 : nv) * amp;
        amp *= 0.5;
        period *= 2;
      }
      height[y * size + x] = h;
      // Cracks: where a noise field crosses zero → thin connected lines.
      const c1 = Math.abs(noise(u * 8, v * 8, 8, 97) + noise(u * 32, v * 32, 32, 13) * 0.25);
      crack[y * size + x] = Math.pow(Math.max(0, 1 - c1 * 9), 2);
    }
  }

  let hMin = Infinity, hMax = -Infinity;
  for (const h of height) { hMin = Math.min(hMin, h); hMax = Math.max(hMax, h); }
  const hRange = hMax - hMin || 1;

  const sx = new Float32Array(n), sy = new Float32Array(n);
  let maxSlope = 1e-6;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = y * size + x;
      const r = y * size + ((x + 1) % size), l = y * size + ((x - 1 + size) % size);
      const d = ((y + 1) % size) * size + x, t = ((y - 1 + size) % size) * size + x;
      sx[i] = (height[r] - height[l]) * 0.5 / hRange;
      sy[i] = (height[d] - height[t]) * 0.5 / hRange;
      maxSlope = Math.max(maxSlope, Math.abs(sx[i]), Math.abs(sy[i]));
    }
  }

  const data = new Uint8Array(n * 4);
  for (let i = 0; i < n; i++) {
    data[i * 4] = Math.round((sx[i] / maxSlope * 0.5 + 0.5) * 255);
    data[i * 4 + 1] = Math.round((sy[i] / maxSlope * 0.5 + 0.5) * 255);
    data[i * 4 + 2] = Math.round(((height[i] - hMin) / hRange) * 255);
    data[i * 4 + 3] = Math.round(Math.min(1, crack[i]) * 255);
  }

  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}
