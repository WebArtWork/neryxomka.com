/**
 * Walking through an apartment (the walk mode of VRoom): a first-person camera at eye height that slides along
 * the walls. Doors are open gaps, windows and everything else are walls. Works in plan space (x, z), the
 * Three.js camera is placed by VroomRenderer.
 */
import { Vec2, wallSpans } from './vroom-geometry';
import { VroomProject } from './vroom.interface';

/** A solid stretch of wall as an oriented box: centre line from o along dir, t0..t1, half thick. */
export interface Obstacle {
	o: Vec2;
	dir: Vec2;
	t0: number;
	t1: number;
	half: number;
}

/** The body: a circle of this radius, metres. */
export const WALK_RADIUS = 0.22;
export const WALK_SPEED = 2.2;
export const WALK_EYE_DEFAULT = 1.7;

/** The solid parts of the walls at body height: the wall minus its doors (windows and their sills block). */
export function walkObstacles(project: VroomProject): Obstacle[] {
	const list: Obstacle[] = [];
	for (const span of wallSpans(project)) {
		const gaps = span.openings
			.filter((op) => !op.window && op.sill < 0.3)
			.map((op) => [op.pos - op.width / 2, op.pos + op.width / 2] as [number, number])
			.sort((a, b) => a[0] - b[0]);
		let cursor = span.t0;
		for (const [lo, hi] of gaps) {
			const a = Math.max(lo, span.t0);
			const b = Math.min(hi, span.t1);
			if (b - a < 0.1 || a < cursor - 1e-4) continue;
			list.push({ o: span.o, dir: span.dir, t0: cursor, t1: a, half: span.half });
			cursor = b;
		}
		list.push({ o: span.o, dir: span.dir, t0: cursor, t1: span.t1, half: span.half });
	}
	return list.filter((box) => box.t1 - box.t0 > 0.01);
}

/** Pushes a circle out of one box; returns the corrected centre. */
function pushOut(p: Vec2, box: Obstacle, radius: number): Vec2 {
	const rx = p.x - box.o.x;
	const rz = p.z - box.o.z;
	// local coordinates: t along the wall, n across it
	const t = rx * box.dir.x + rz * box.dir.z;
	const n = -rx * box.dir.z + rz * box.dir.x;
	const ct = Math.min(Math.max(t, box.t0), box.t1);
	const cn = Math.min(Math.max(n, -box.half), box.half);
	let dt = t - ct;
	let dn = n - cn;
	let dist = Math.hypot(dt, dn);
	if (dist >= radius) return p;

	if (dist < 1e-6) {
		// the centre is inside the box: leave through the nearest face
		const toStart = t - box.t0;
		const toEnd = box.t1 - t;
		const toLeft = n + box.half;
		const toRight = box.half - n;
		const least = Math.min(toStart, toEnd, toLeft, toRight);
		if (least === toLeft) { dt = 0; dn = -1; } else if (least === toRight) { dt = 0; dn = 1; } else if (least === toStart) { dt = -1; dn = 0; } else { dt = 1; dn = 0; }
		dist = 1;
		const push = radius + least;
		const lt = dt / dist;
		const ln = dn / dist;
		return {
			x: p.x + (lt * box.dir.x - ln * box.dir.z) * push,
			z: p.z + (lt * box.dir.z + ln * box.dir.x) * push,
		};
	}

	const push = radius - dist;
	const lt = dt / dist;
	const ln = dn / dist;
	return {
		x: p.x + (lt * box.dir.x - ln * box.dir.z) * push,
		z: p.z + (lt * box.dir.z + ln * box.dir.x) * push,
	};
}

/** Moves a point by (dx, dz) and slides along the walls. */
export function walkStep(from: Vec2, dx: number, dz: number, obstacles: Obstacle[], radius = WALK_RADIUS): Vec2 {
	// small steps so a fast walker cannot tunnel through a thin wall
	const steps = Math.max(1, Math.ceil(Math.hypot(dx, dz) / (radius * 0.5)));
	let p = { x: from.x, z: from.z };
	for (let i = 0; i < steps; i++) {
		p = { x: p.x + dx / steps, z: p.z + dz / steps };
		for (let pass = 0; pass < 3; pass++) {
			let moved = false;
			for (const box of obstacles) {
				const q = pushOut(p, box, radius);
				if (q !== p) {
					p = q;
					moved = true;
				}
			}
			if (!moved) break;
		}
	}
	return p;
}

/** A free place to start: the first room name, else the middle of the plan, moved out of any wall. */
export function walkStart(project: VroomProject, obstacles: Obstacle[]): Vec2 {
	const candidates: Vec2[] = project.rooms.map((r) => ({ x: r.x, z: r.z }));
	let sx = 0;
	let sz = 0;
	let count = 0;
	for (const wall of wallSpans(project)) {
		sx += wall.o.x;
		sz += wall.o.z;
		count++;
	}
	if (count) candidates.push({ x: sx / count, z: sz / count });
	for (const c of candidates) {
		const p = walkStep(c, 0, 0, obstacles);
		if (Math.hypot(p.x - c.x, p.z - c.z) < 0.5) return p;
	}
	return candidates[0] ?? { x: 0, z: 0 };
}

/** The distance from p along (dx, dz) to the first wall, or `max` when nothing is in the way. */
function rayDistance(p: Vec2, dx: number, dz: number, obstacles: Obstacle[], max: number): number {
	let best = max;
	for (const box of obstacles) {
		// the ray in the box's frame: t along the wall, n across it
		const rt = (p.x - box.o.x) * box.dir.x + (p.z - box.o.z) * box.dir.z;
		const rn = -(p.x - box.o.x) * box.dir.z + (p.z - box.o.z) * box.dir.x;
		const dt = dx * box.dir.x + dz * box.dir.z;
		const dn = -dx * box.dir.z + dz * box.dir.x;
		let lo = 0;
		let hi = best;
		for (const [origin, dir, min, maxAt] of [
			[rt, dt, box.t0, box.t1],
			[rn, dn, -box.half, box.half],
		] as const) {
			if (Math.abs(dir) < 1e-9) {
				if (origin < min || origin > maxAt) {
					hi = -1;
					break;
				}
			} else {
				const a = (min - origin) / dir;
				const b = (maxAt - origin) / dir;
				lo = Math.max(lo, Math.min(a, b));
				hi = Math.min(hi, Math.max(a, b));
			}
		}
		if (hi >= lo && lo < best) best = lo;
	}
	return best;
}

/** The way to look when the walk starts: the direction with the most free room in front. Yaw as VroomRenderer uses it. */
export function walkHeading(p: Vec2, obstacles: Obstacle[]): number {
	let bestYaw = 0;
	let bestDistance = -1;
	for (let i = 0; i < 24; i++) {
		const yaw = (i / 24) * Math.PI * 2;
		const d = rayDistance(p, -Math.sin(yaw), Math.cos(yaw), obstacles, 12);
		if (d > bestDistance + 1e-6) {
			bestDistance = d;
			bestYaw = yaw;
		}
	}
	return bestYaw;
}
