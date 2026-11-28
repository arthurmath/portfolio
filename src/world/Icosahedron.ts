import * as THREE from 'three';
import { Updatable } from '../types';

const PHI = (1 + Math.sqrt(5)) / 2;
const MODEL_RADIUS = 0.8;
// const EDGE_RADIUS = 0.004;

const GREAT_ICOSAHEDRON_FACES: [number, number, number][] = [
    [0, 2, 6],
    [0, 2, 7],
    [0, 6, 11],
    [0, 7, 10],
    [0, 10, 11],
    [1, 3, 4],
    [1, 3, 5],
    [1, 4, 11],
    [1, 5, 10],
    [1, 10, 11],
    [2, 6, 9],
    [2, 7, 8],
    [2, 8, 9],
    [3, 4, 9],
    [3, 5, 8],
    [3, 8, 9],
    [4, 6, 9],
    [4, 6, 11],
    [5, 7, 8],
    [5, 7, 10],
];

const FACE_COLORS = [
    0xffad72,
    0x4f48b2,
    0x993558,
    0xf8f7dc,
    0x2d9fdf,
    0x89c5f4,
    0xcaff9e,
    0xffffd1,
    0xdd6d25,
    0xffd06f,
    0x8a4fc4,
    0x2fbf71,
    0xff8fb3,
    0x64d2ff,
    0xf2f0bd,
    0x3f3a8f,
    0xa13c66,
    0xb9f58a,
    0xb2fba5,
    0xffffff,
];

// Global darkening applied on top of FACE_COLORS.
const FACE_TINT = 0xd8d8d8;
// Saturation multiplier applied to each face color (1 = unchanged).
const FACE_SATURATION = 1.35;

export class Icosaedre implements Updatable {
    readonly group: THREE.Group;
    private innerGroup: THREE.Group;

    constructor() {
        this.group = new THREE.Group();
        this.group.name = 'Icosaedre';

        const parts = this.buildIcosaedre();
        this.group.add(parts.innerGroup);
        this.innerGroup = parts.innerGroup;
    }

    /**
     * Update method for animations.
     */
    update(delta: number, elapsed: number): void {
        // Slow up and down movement (bobbing) on Y axis
        this.innerGroup.position.y = Math.sin(elapsed * 1.0) * 0.2;

        // Slow rotation on X and Y axes
        this.innerGroup.rotation.x += delta * 0.3;
        this.innerGroup.rotation.y += delta * 0.3;

        // Subtle tilt
        // this.innerGroup.rotation.x = -0.32 + Math.sin(elapsed * 0.5) * 0.02;
    }

    private buildIcosaedre() {
        const innerGroup = new THREE.Group();
        innerGroup.rotation.set(-0.32, 0.35, 0.18);

        const sourceVertices = this.createIcosahedronVertices(MODEL_RADIUS);
        const geometry = this.createGreatIcosahedronGeometry(sourceVertices);
        const material = new THREE.MeshBasicMaterial({
            vertexColors: true,
            // Multiplies every face color: lower = darker overall.
            color: FACE_TINT,
            side: THREE.DoubleSide,
        });

        const mesh = new THREE.Mesh(geometry, material);
        mesh.castShadow = false;
        mesh.receiveShadow = false;
        innerGroup.add(mesh);

        // innerGroup.add(this.createEdgeOutlines(sourceVertices, EDGE_RADIUS));

        return { innerGroup };
    }

    private createIcosahedronVertices(radius: number): THREE.Vector3[] {
        // Black vertices
        const baseVertices: [number, number, number][] = [
            [0, 1, PHI],
            [0, -1, PHI],
            [0, 1, -PHI],
            [0, -1, -PHI],
            [1, PHI, 0],
            [-1, PHI, 0],
            [1, -PHI, 0],
            [-1, -PHI, 0],
            [PHI, 0, 1],
            [-PHI, 0, 1],
            [PHI, 0, -1],
            [-PHI, 0, -1],
        ];
        const scale = radius / Math.sqrt(1 + PHI * PHI);

        return baseVertices.map(([x, y, z]) => new THREE.Vector3(x * scale, y * scale, z * scale));
    }

    private createGreatIcosahedronGeometry(sourceVertices: THREE.Vector3[]): THREE.BufferGeometry {
        const positions: number[] = [];
        const colors: number[] = [];
        const color = new THREE.Color();
        const hsl = { h: 0, s: 0, l: 0 };

        for (let faceIndex = 0; faceIndex < GREAT_ICOSAHEDRON_FACES.length; faceIndex++) {
            const face = [...GREAT_ICOSAHEDRON_FACES[faceIndex]] as [number, number, number];
            const a = sourceVertices[face[0]];
            const b = sourceVertices[face[1]];
            const c = sourceVertices[face[2]];
            const normal = new THREE.Vector3().subVectors(b, a).cross(new THREE.Vector3().subVectors(c, a));
            const center = new THREE.Vector3().addVectors(a, b).add(c).multiplyScalar(1 / 3);

            if (normal.dot(center) < 0) {
                [face[1], face[2]] = [face[2], face[1]];
            }

            color.setHex(FACE_COLORS[faceIndex % FACE_COLORS.length]);
            color.getHSL(hsl);
            color.setHSL(hsl.h, Math.min(1, hsl.s * FACE_SATURATION), hsl.l);

            for (const vertexIndex of face) {
                const vertex = sourceVertices[vertexIndex];
                positions.push(vertex.x, vertex.y, vertex.z);
                colors.push(color.r, color.g, color.b);
            }
        }

        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
        geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
        geometry.computeVertexNormals();
        geometry.computeBoundingSphere();
        geometry.computeBoundingBox();

        return geometry;
    }

    // private createEdgeOutlines(vertices: THREE.Vector3[], edgeRadius: number): THREE.InstancedMesh {
    //     const edgeKeys = new Set<string>();
    //     const edges: [number, number][] = [];

    //     for (const face of GREAT_ICOSAHEDRON_FACES) {
    //         const faceEdges: [number, number][] = [
    //             [face[0], face[1]],
    //             [face[1], face[2]],
    //             [face[2], face[0]],
    //         ];

    //         for (const [a, b] of faceEdges) {
    //             const start = Math.min(a, b);
    //             const end = Math.max(a, b);
    //             const key = `${start}:${end}`;

    //             if (!edgeKeys.has(key)) {
    //                 edgeKeys.add(key);
    //                 edges.push([start, end]);
    //             }
    //         }
    //     }

    //     const geometry = new THREE.CylinderGeometry(edgeRadius, edgeRadius, 1, 6);
    //     const material = new THREE.MeshBasicMaterial({ color: 0x111111 });
    //     const outlines = new THREE.InstancedMesh(geometry, material, edges.length);
    //     const yAxis = new THREE.Vector3(0, 1, 0);
    //     const direction = new THREE.Vector3();
    //     const midpoint = new THREE.Vector3();
    //     const scale = new THREE.Vector3();
    //     const rotation = new THREE.Quaternion();
    //     const matrix = new THREE.Matrix4();

    //     for (let i = 0; i < edges.length; i++) {
    //         const [startIndex, endIndex] = edges[i];
    //         const start = vertices[startIndex];
    //         const end = vertices[endIndex];
    //         const length = start.distanceTo(end);

    //         direction.subVectors(end, start).normalize();
    //         midpoint.addVectors(start, end).multiplyScalar(0.5);
    //         rotation.setFromUnitVectors(yAxis, direction);
    //         scale.set(1, length, 1);
    //         matrix.compose(midpoint, rotation, scale);
    //         outlines.setMatrixAt(i, matrix);
    //     }

    //     outlines.instanceMatrix.needsUpdate = true;
    //     outlines.castShadow = false;
    //     outlines.receiveShadow = false;

    //     return outlines;
    // }
}