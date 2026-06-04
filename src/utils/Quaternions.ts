import * as THREE from 'three';


export class QuaternionCurve {
    points: THREE.Quaternion[];

    constructor(points: THREE.Quaternion[]) {
        this.points = points;
        for (let i = 1; i < this.points.length; i++) {
            if (this.points[i - 1].dot(this.points[i]) < 0) {
                this.points[i].set(-this.points[i].x, -this.points[i].y, -this.points[i].z, -this.points[i].w);
            }
        }
    }

    getPoint(t: number, optionalTarget = new THREE.Quaternion()): THREE.Quaternion {
        const points = this.points;
        const p = (points.length - 1) * t;
        let intPoint = Math.floor(p);
        let weight = p - intPoint;

        if (weight === 0 && intPoint === points.length - 1) {
            intPoint = points.length - 2;
            weight = 1;
        }

        const p0 = points[intPoint === 0 ? intPoint : intPoint - 1];
        const p1 = points[intPoint];
        const p2 = points[intPoint > points.length - 2 ? points.length - 1 : intPoint + 1];
        const p3 = points[intPoint > points.length - 3 ? points.length - 1 : intPoint + 2];

        const catmullRom = (p0: number, p1: number, p2: number, p3: number, t: number) => {
            const v0 = (p2 - p0) * 0.5;
            const v1 = (p3 - p1) * 0.5;
            const t2 = t * t;
            const t3 = t * t2;
            return (2 * p1 - 2 * p2 + v0 + v1) * t3 + (-3 * p1 + 3 * p2 - 2 * v0 - v1) * t2 + v0 * t + p1;
        };

        optionalTarget.set(
            catmullRom(p0.x, p1.x, p2.x, p3.x, weight),
            catmullRom(p0.y, p1.y, p2.y, p3.y, weight),
            catmullRom(p0.z, p1.z, p2.z, p3.z, weight),
            catmullRom(p0.w, p1.w, p2.w, p3.w, weight)
        ).normalize();

        return optionalTarget;
    }
}

// 1. Computes the exact camera quaternion orientation (dummyCam.quaternion) at each waypoint using its position, lookAt, and roll.
// 2. Pre-aligns the quaternions to ensure they follow the shortest angular path (by flipping quaternions if their dot product with the previous one is negative).
// 3. Smoothly interpolates the four quaternion components using Catmull-Rom cubic splines.
// 4. Normalizes the resulting quaternion, guaranteeing a $C^1$ continuous orientation curve.