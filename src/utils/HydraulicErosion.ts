/**
 * Particle-based hydraulic erosion on a square height map (after Hans Theobald
 * Beyer, "Implementation of a method for hydraulic erosion", 2015).
 *
 * Each droplet spawns on the map, follows the slope with some inertia, picks up
 * sediment where it accelerates downhill and drops it where it slows down or
 * climbs. Thousands of droplets carve branching gullies, sharpen ridges and
 * leave debris fans at the foot of slopes.
 *
 * Heights are expected roughly in 0..1 with a grid spacing of 1 (the regime the
 * default parameters are tuned for). Runs once on the CPU.
 */

export interface ErosionOptions {
  droplets: number;
  /** Indices of the cells droplets may spawn in. */
  spawnCells: Int32Array | number[];
  seed?: number;
  radius?: number;
  inertia?: number;
  capacityFactor?: number;
  minCapacity?: number;
  erodeSpeed?: number;
  depositSpeed?: number;
  evaporateSpeed?: number;
  gravity?: number;
  maxLifetime?: number;
}

/**
 * Erodes `map` (size × size, row-major) in place.
 * Returns the accumulated water flow per cell (useful for gully shading).
 */
export function erode(map: Float32Array, size: number, opts: ErosionOptions): Float32Array {
  const radius = opts.radius ?? 2;
  const inertia = opts.inertia ?? 0.05;
  const capacityFactor = opts.capacityFactor ?? 4;
  const minCapacity = opts.minCapacity ?? 0.01;
  const erodeSpeed = opts.erodeSpeed ?? 0.3;
  const depositSpeed = opts.depositSpeed ?? 0.3;
  const evaporateSpeed = opts.evaporateSpeed ?? 0.01;
  const gravity = opts.gravity ?? 4;
  const maxLifetime = opts.maxLifetime ?? 30;

  let seed = (opts.seed ?? 1) | 0 || 1;
  const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;

  // Circular erosion brush (same weights everywhere; bounds checked on use).
  const brushDx: number[] = [];
  const brushDz: number[] = [];
  const brushW: number[] = [];
  let wSum = 0;
  for (let dz = -radius; dz <= radius; dz++) {
    for (let dx = -radius; dx <= radius; dx++) {
      const d = Math.hypot(dx, dz);
      if (d > radius) continue;
      const w = 1 - d / radius;
      brushDx.push(dx); brushDz.push(dz); brushW.push(w);
      wSum += w;
    }
  }
  for (let i = 0; i < brushW.length; i++) brushW[i] /= wSum;

  const flow = new Float32Array(size * size);
  const spawn = opts.spawnCells;
  if (spawn.length === 0) return flow;

  // Bilinear height + gradient at a fractional position.
  let gH = 0, gX = 0, gZ = 0;
  const sample = (px: number, pz: number) => {
    const x = px | 0, z = pz | 0;
    const u = px - x, v = pz - z;
    const i = z * size + x;
    const nw = map[i], ne = map[i + 1], sw = map[i + size], se = map[i + size + 1];
    gX = (ne - nw) * (1 - v) + (se - sw) * v;
    gZ = (sw - nw) * (1 - u) + (se - ne) * u;
    gH = nw * (1 - u) * (1 - v) + ne * u * (1 - v) + sw * (1 - u) * v + se * u * v;
  };

  for (let d = 0; d < opts.droplets; d++) {
    const cell = spawn[(rand() * spawn.length) | 0];
    let px = (cell % size) + rand();
    let pz = ((cell / size) | 0) + rand();
    if (px >= size - 1 || pz >= size - 1) continue;

    let dirX = 0, dirZ = 0;
    let speed = 1, water = 1, sediment = 0;

    for (let life = 0; life < maxLifetime; life++) {
      const nodeX = px | 0, nodeZ = pz | 0;
      const idx = nodeZ * size + nodeX;
      const u = px - nodeX, v = pz - nodeZ;

      sample(px, pz);
      const h = gH;
      dirX = dirX * inertia - gX * (1 - inertia);
      dirZ = dirZ * inertia - gZ * (1 - inertia);
      const len = Math.hypot(dirX, dirZ);
      if (len < 1e-9) break;
      dirX /= len; dirZ /= len;
      px += dirX; pz += dirZ;
      if (px < 0 || pz < 0 || px >= size - 1 || pz >= size - 1) break;

      sample(px, pz);
      const deltaH = gH - h;
      const capacity = Math.max(-deltaH * speed * water * capacityFactor, minCapacity);

      if (sediment > capacity || deltaH > 0) {
        // Fill the pit we climbed out of, or drop the surplus.
        const amount = deltaH > 0 ? Math.min(deltaH, sediment) : (sediment - capacity) * depositSpeed;
        sediment -= amount;
        map[idx] += amount * (1 - u) * (1 - v);
        map[idx + 1] += amount * u * (1 - v);
        map[idx + size] += amount * (1 - u) * v;
        map[idx + size + 1] += amount * u * v;
      } else {
        // Never dig deeper than the height difference (avoids pits).
        const amount = Math.min((capacity - sediment) * erodeSpeed, -deltaH);
        for (let b = 0; b < brushW.length; b++) {
          const bx = nodeX + brushDx[b], bz = nodeZ + brushDz[b];
          if (bx < 0 || bz < 0 || bx >= size || bz >= size) continue;
          const bi = bz * size + bx;
          const take = Math.min(map[bi], amount * brushW[b]);
          map[bi] -= take;
          sediment += take;
        }
      }

      flow[idx] += water;
      speed = Math.sqrt(Math.max(0, speed * speed - deltaH * gravity));
      water *= 1 - evaporateSpeed;
    }
  }

  return flow;
}
