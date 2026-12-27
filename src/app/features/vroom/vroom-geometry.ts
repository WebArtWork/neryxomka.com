/**
 * Pure geometry of a VRoom apartment, ported from the Unity app (ApartmentWallBuilder.cs, .Openings.cs,
 * .Inner.cs, .Modes.cs). Everything here works in VRoom plan space (x, z on the ground, y up, Unity's
 * axes) and knows nothing about Three.js: vroom-renderer.ts turns the result into meshes.
 */
import {
	VROOM_WALL_THICKNESS,
	VroomInner,
	VroomOpening,
	VroomProject,
	VroomWall,
} from './vroom.interface';

export interface Vec2 {
	x: number;
	z: number;
}

export interface Vec3 {
	x: number;
	y: number;
	z: number;
}

/** Four corners of a quad in plan space, in the Unity winding order. */
export type Quad = [Vec3, Vec3, Vec3, Vec3];

/** Collects quads, like the MeshBox class of the Unity app. */
export class QuadList {
	readonly quads: Quad[] = [];

	get empty(): boolean {
		return this.quads.length === 0;
	}

	add(a: Vec3, b: Vec3, c: Vec3, d: Vec3): void {
		this.quads.push([a, b, c, d]);
	}
}

/** A door leaf: where its hinge is, how wide and high it is, and how it is hung. */
export interface DoorSpec {
	/** 1 exterior wall, 2 interior wall */
	kind: 1 | 2;
	wall: number;
	index: number;
	o: Vec2;
	dir: Vec2;
	lo: number;
	hi: number;
	height: number;
	op: VroomOpening;
}

export interface ApartmentGeometry {
	/** corner centres of the exterior contour: start of wall 0, then the end of every wall */
	points: Vec2[];
	exterior: QuadList;
	interior: QuadList;
	/** door leaves and window frames */
	wood: QuadList;
	/** window panes */
	glass: QuadList;
	doors: DoorSpec[];
	/** the floor polygon (closed contours only), counter-clockwise seen from above */
	floor: Vec2[];
	/** the tallest exterior wall */
	top: number;
}

export const DOOR_OPEN_ANGLE = 88;
const CLOSE_TOLERANCE = 0.15;

const deg = Math.PI / 180;
const v2 = (x: number, z: number): Vec2 => ({ x, z });
const add = (a: Vec2, b: Vec2): Vec2 => v2(a.x + b.x, a.z + b.z);
const sub = (a: Vec2, b: Vec2): Vec2 => v2(a.x - b.x, a.z - b.z);
const mul = (a: Vec2, s: number): Vec2 => v2(a.x * s, a.z * s);
const dot = (a: Vec2, b: Vec2): number => a.x * b.x + a.z * b.z;
export const distance = (a: Vec2, b: Vec2): number => Math.hypot(a.x - b.x, a.z - b.z);

function normalized(a: Vec2): Vec2 {
	const len = Math.hypot(a.x, a.z);
	return len < 1e-9 ? v2(0, 0) : v2(a.x / len, a.z / len);
}

const clamp = (value: number, min: number, max: number): number =>
	Math.min(Math.max(value, min), max);

/** Corner centres in plan: start of wall 0, then the end of every wall (Points() in the Unity app). */
export function contourPoints(project: Pick<VroomProject, 'walls' | 'ox' | 'oz' | 'h0' | 'closed'>): Vec2[] {
	const points: Vec2[] = [v2(project.ox, project.oz)];
	let heading = project.h0;

	for (const wall of project.walls) {
		const dir = v2(Math.cos(heading * deg), Math.sin(heading * deg));
		points.push(add(points[points.length - 1], mul(dir, wall.width)));
		heading += 180 - wall.angle;
	}

	if (project.closed && points.length > 1) points[points.length - 1] = points[0];

	return points;
}

/** Heading in degrees of every exterior wall (the direction it runs from its start corner). */
export function wallHeadings(project: Pick<VroomProject, 'walls' | 'h0'>): number[] {
	const headings: number[] = [];
	let heading = project.h0;

	for (const wall of project.walls) {
		headings.push(heading);
		heading += 180 - wall.angle;
	}

	return headings;
}

/** Gap between the end of the last wall and the start of the first one (closing the contour). */
export function contourGap(project: VroomProject): number {
	const points = contourPoints({ ...project, closed: false });
	return distance(points[points.length - 1], points[0]);
}

/** True when the last wall ends close enough to the start for the contour to close by itself. */
export function closesByItself(project: VroomProject): boolean {
	return project.walls.length >= 3 && contourGap(project) < CLOSE_TOLERANCE;
}

export function distanceToSegment(p: Vec2, a: Vec2, b: Vec2): number {
	const ab = sub(b, a);
	const len2 = dot(ab, ab);
	if (len2 < 1e-12) return distance(p, a);
	const t = clamp(dot(sub(p, a), ab) / len2, 0, 1);
	return distance(p, add(a, mul(ab, t)));
}

// ------------------------------------------------------------------ boxes around openings

/** One box along a line: from t0 to t1 on the line from o along dir, half thick, from y0 to y1. */
export function addBox(
	list: QuadList,
	o: Vec2,
	dir: Vec2,
	t0: number,
	t1: number,
	half: number,
	y0: number,
	y1: number,
): void {
	if (t1 - t0 < 1e-4 || y1 - y0 < 1e-4) return;

	const side = mul(v2(-dir.z, dir.x), half);
	const a = add(o, mul(dir, t0));
	const b = add(o, mul(dir, t1));
	const c = [add(a, side), add(b, side), sub(b, side), sub(a, side)];
	const P = (p: Vec2, y: number): Vec3 => ({ x: p.x, y, z: p.z });

	list.add(P(c[0], y1), P(c[1], y1), P(c[2], y1), P(c[3], y1));
	if (y0 > 0.001) list.add(P(c[3], y0), P(c[2], y0), P(c[1], y0), P(c[0], y0));

	for (let k = 0; k < 4; k++) {
		const p = c[k];
		const q = c[(k + 1) % 4];
		list.add(P(p, y0), P(q, y0), P(q, y1), P(p, y1));
	}
}

/**
 * A wall from t0 to t1 along the line that starts at o: solid boxes between the openings, below and above
 * each of them, a frame and glass for every window, and a door spec for every door.
 */
function wallBoxes(
	geometry: ApartmentGeometry,
	solid: QuadList,
	o: Vec2,
	dir: Vec2,
	t0: number,
	t1: number,
	half: number,
	h: number,
	ops: VroomOpening[] | undefined,
	kind: 1 | 2,
	wall: number,
): void {
	const src = ops ?? [];
	const order = src.map((_, index) => index).sort((x, y) => src[x].pos - src[y].pos);
	let cursor = t0;

	for (const index of order) {
		const op = src[index];
		const lo = Math.max(op.pos - op.width * 0.5, t0);
		const hi = Math.min(op.pos + op.width * 0.5, t1);
		if (hi - lo < 0.1 || lo < cursor - 1e-4) continue;

		const sill = clamp(op.sill, 0, h - 0.1);
		const top = clamp(sill + op.height, sill + 0.1, h);
		addBox(solid, o, dir, cursor, lo, half, 0, h);
		addBox(solid, o, dir, lo, hi, half, 0, sill);
		addBox(solid, o, dir, lo, hi, half, top, h);

		if (op.window) {
			addBox(geometry.glass, o, dir, lo, hi, 0.01, sill, top);
			const bar = 0.05;
			const fh = half * 0.8;
			addBox(geometry.wood, o, dir, lo, hi, fh, sill, sill + bar);
			addBox(geometry.wood, o, dir, lo, hi, fh, top - bar, top);
			addBox(geometry.wood, o, dir, lo, lo + bar, fh, sill, top);
			addBox(geometry.wood, o, dir, hi - bar, hi, fh, sill, top);
			if (hi - lo > 1.0) {
				const mid = (lo + hi) * 0.5;
				addBox(geometry.wood, o, dir, mid - bar * 0.5, mid + bar * 0.5, fh, sill, top);
			}
		} else {
			geometry.doors.push({ kind, wall, index, o, dir, lo, hi, height: Math.max(0.2, top - 0.03), op });
		}

		cursor = hi;
	}

	addBox(solid, o, dir, cursor, t1, half, 0, h);
}

// ------------------------------------------------------------------ interior walls

/** An end of an interior wall that stops short of an exterior wall is extended (up to 1.3 m) to meet it. */
function extendToOuterWall(end: Vec2, dir: Vec2, points: Vec2[], walls: VroomWall[], height: number): Vec2 {
	let best = 1.3;

	for (let i = 0; i + 1 < points.length; i++) {
		// a low parapet is not a wall to run into
		if (i < walls.length && walls[i].height < height - 0.01) continue;
		const c = points[i];
		const e = sub(points[i + 1], c);
		const denom = dir.x * e.z - dir.z * e.x;
		if (Math.abs(denom) < 1e-5) continue;
		const d = sub(c, end);
		const t = (d.x * e.z - d.z * e.x) / denom;
		const u = (d.x * dir.z - d.z * dir.x) / denom;
		if (t >= 0 && t < best && u >= 0 && u <= 1) best = t;
	}

	return best < 1.3 ? add(end, mul(dir, best)) : end;
}

export function innerEnds(project: VroomProject, points: Vec2[], w: VroomInner): [Vec2, Vec2] {
	const a = v2(w.x1, w.z1);
	const b = v2(w.x2, w.z2);
	const dir = normalized(sub(b, a));
	if ((dir.x === 0 && dir.z === 0) || !project.closed || project.walls.length < 3) return [a, b];

	return [
		extendToOuterWall(a, mul(dir, -1), points, project.walls, w.height),
		extendToOuterWall(b, dir, points, project.walls, w.height),
	];
}

/** Half the thickness of the wall an interior wall ends on, so it stops flush with that wall's far face. */
export function endReach(project: VroomProject, points: Vec2[], p: Vec2, self: number): number {
	let reach = 0;

	project.inner.forEach((o, i) => {
		if (i === self) return;
		if (distanceToSegment(p, v2(o.x1, o.z1), v2(o.x2, o.z2)) < 0.03) reach = Math.max(reach, o.thickness * 0.5);
	});

	for (let i = 0; i + 1 < points.length; i++) {
		if (distanceToSegment(p, points[i], points[i + 1]) < 0.03) {
			reach = Math.max(reach, VROOM_WALL_THICKNESS * 0.5);
		}
	}

	return reach;
}

// ------------------------------------------------------------------ the whole apartment

export function buildApartmentGeometry(project: VroomProject): ApartmentGeometry {
	const points = contourPoints(project);
	const geometry: ApartmentGeometry = {
		points,
		exterior: new QuadList(),
		interior: new QuadList(),
		wood: new QuadList(),
		glass: new QuadList(),
		doors: [],
		floor: [],
		top: project.walls.reduce((max, wall) => Math.max(max, wall.height), 0),
	};

	// Every exterior wall is its own set of boxes along its centre line, each end pushed out by half the
	// thickness, so neighbouring walls overlap at the corners.
	const half = VROOM_WALL_THICKNESS * 0.5;
	project.walls.forEach((wall, i) => {
		const a = points[i];
		const b = points[i + 1];
		const len = distance(a, b);
		const dir = normalized(sub(b, a));
		if (dir.x === 0 && dir.z === 0) return;
		wallBoxes(geometry, geometry.exterior, a, dir, -half, len + half, half, wall.height, wall.openings, 1, i);
	});

	project.inner.forEach((w, i) => {
		const rawA = v2(w.x1, w.z1);
		const dir = normalized(sub(v2(w.x2, w.z2), rawA));
		if (dir.x === 0 && dir.z === 0) return;
		const [a, b] = innerEnds(project, points, w);
		wallBoxes(
			geometry,
			geometry.interior,
			rawA,
			dir,
			dot(sub(a, rawA), dir) - endReach(project, points, a, i),
			dot(sub(b, rawA), dir) + endReach(project, points, b, i),
			w.thickness * 0.5,
			w.height,
			w.openings,
			2,
			i,
		);
	});

	if (project.closed && project.walls.length >= 3) geometry.floor = points.slice(0, -1);

	return geometry;
}

/** A straight stretch of wall in the plan: from t0 to t1 along the line that starts at o, half thick on each side. */
export interface WallSpan {
	o: Vec2;
	dir: Vec2;
	t0: number;
	t1: number;
	half: number;
	height: number;
	openings: VroomOpening[];
}

/**
 * Every wall of the plan as the stretch the geometry builds boxes along (the same ends and thickness as
 * buildApartmentGeometry), for things that need the walls without their meshes: walking collision.
 */
export function wallSpans(project: VroomProject): WallSpan[] {
	const points = contourPoints(project);
	const spans: WallSpan[] = [];
	const half = VROOM_WALL_THICKNESS * 0.5;

	project.walls.forEach((wall, i) => {
		const a = points[i];
		const b = points[i + 1];
		const dir = normalized(sub(b, a));
		if (dir.x === 0 && dir.z === 0) return;
		spans.push({ o: a, dir, t0: -half, t1: distance(a, b) + half, half, height: wall.height, openings: wall.openings ?? [] });
	});

	project.inner.forEach((w, i) => {
		const rawA = v2(w.x1, w.z1);
		const dir = normalized(sub(v2(w.x2, w.z2), rawA));
		if (dir.x === 0 && dir.z === 0) return;
		const [a, b] = innerEnds(project, points, w);
		spans.push({
			o: rawA,
			dir,
			t0: dot(sub(a, rawA), dir) - endReach(project, points, a, i),
			t1: dot(sub(b, rawA), dir) + endReach(project, points, b, i),
			half: w.thickness * 0.5,
			height: w.height,
			openings: w.openings ?? [],
		});
	});

	return spans;
}

// ------------------------------------------------------------------ doors

/** Direction (in plan) of a door leaf open by angleDeg. */
export function doorLeafDir(op: VroomOpening, dir: Vec2, angleDeg: number): Vec2 {
	const closedDir = op.hingeEnd ? mul(dir, -1) : dir;
	const n = mul(v2(-dir.z, dir.x), op.swingBack ? -1 : 1);
	const a = angleDeg * deg;
	return add(mul(closedDir, Math.cos(a)), mul(n, Math.sin(a)));
}

export function doorHinge(d: DoorSpec): Vec2 {
	return add(d.o, mul(d.dir, d.op.hingeEnd ? d.hi : d.lo));
}

/** The two ends of an opening on its wall. */
export function openingSpan(a: Vec2, b: Vec2, op: VroomOpening): [Vec2, Vec2] {
	const dir = normalized(sub(b, a));
	return [add(a, mul(dir, op.pos - op.width * 0.5)), add(a, mul(dir, op.pos + op.width * 0.5))];
}

/** Bounds of the contour in plan (or of the interior walls when there is no contour yet). */
export function planBounds(project: VroomProject): { min: Vec2; max: Vec2 } | null {
	const pts: Vec2[] = [...contourPoints(project)];
	for (const w of project.inner) pts.push(v2(w.x1, w.z1), v2(w.x2, w.z2));
	if (!project.walls.length && !project.inner.length) return null;

	return pts.reduce(
		(box, p) => ({
			min: v2(Math.min(box.min.x, p.x), Math.min(box.min.z, p.z)),
			max: v2(Math.max(box.max.x, p.x), Math.max(box.max.z, p.z)),
		}),
		{ min: v2(Infinity, Infinity), max: v2(-Infinity, -Infinity) },
	);
}
