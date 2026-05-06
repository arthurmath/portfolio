import * as THREE from 'three';

export const ISLAND_TOP_RADIUS = 10;
export const ISLAND_TOP_Y = 0.5;

const CLIFF_COLOR = 0xd6a05f;
const GRASS_COLOR = 0x6dbe45;
const HILL_COLOR = 0x4ea83a;

/**
 * Stylized low-poly island.
 *  - cliff base flared at the bottom (sandy color, flat-shaded)
 *  - top grass disc with mild vertex jitter
 *  - a few small hill mounds (low-poly icosahedrons)
 */
export class Island {
  readonly group: THREE.Group;

  constructor() {
    this.group = new THREE.Group();
    this.group.name = 'Island';

    const cliffGeo = new THREE.CylinderGeometry(
      ISLAND_TOP_RADIUS,
      ISLAND_TOP_RADIUS + 1.6,
      3.4,
      14,
      1,
      false,
    );
    cliffGeo.translate(0, -1.7, 0);
    const cliffMat = new THREE.MeshLambertMaterial({ color: CLIFF_COLOR, flatShading: true });
    const cliff = new THREE.Mesh(cliffGeo, cliffMat);
    cliff.name = 'IslandCliff';
    this.group.add(cliff);

    const topGeo = new THREE.CylinderGeometry(
      ISLAND_TOP_RADIUS,
      ISLAND_TOP_RADIUS,
      ISLAND_TOP_Y * 2,
      16,
      1,
      false,
    );
    Island.jitterTopVertices(topGeo, ISLAND_TOP_Y * 0.6);
    topGeo.computeVertexNormals();
    const topMat = new THREE.MeshLambertMaterial({ color: GRASS_COLOR, flatShading: true });
    const top = new THREE.Mesh(topGeo, topMat);
    top.name = 'IslandTop';
    top.position.y = 0;
    this.group.add(top);

    this.addHills();
  }

  private addHills(): void {
    const hillMat = new THREE.MeshLambertMaterial({ color: HILL_COLOR, flatShading: true });
    const hills: Array<{ pos: [number, number, number]; r: number; sx: number; sy: number }> = [
      { pos: [-3.5, ISLAND_TOP_Y, -2.0], r: 2.4, sx: 1.4, sy: 0.7 },
      { pos: [3.0, ISLAND_TOP_Y, 2.5], r: 1.8, sx: 1.2, sy: 0.6 },
      { pos: [4.5, ISLAND_TOP_Y, -3.5], r: 1.4, sx: 1.0, sy: 0.5 },
    ];
    for (const h of hills) {
      const geo = new THREE.IcosahedronGeometry(h.r, 0);
      const mesh = new THREE.Mesh(geo, hillMat);
      mesh.position.set(h.pos[0], h.pos[1] + h.r * h.sy * 0.3, h.pos[2]);
      mesh.scale.set(h.sx, h.sy, h.sx);
      mesh.rotation.y = Math.random() * Math.PI;
      this.group.add(mesh);
    }
  }

  private static jitterTopVertices(geo: THREE.BufferGeometry, amount: number): void {
    const pos = geo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i);
      if (y > 0) {
        const x = pos.getX(i);
        const z = pos.getZ(i);
        const r = Math.sqrt(x * x + z * z);
        if (r < ISLAND_TOP_RADIUS - 0.2) {
          pos.setY(i, y + (Math.random() - 0.2) * amount);
        }
      }
    }
    pos.needsUpdate = true;
  }
}
