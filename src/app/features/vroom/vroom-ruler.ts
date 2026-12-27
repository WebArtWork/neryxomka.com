import { Vec2, contourPoints, distanceToSegment } from './vroom-geometry';
import { VroomProject } from './vroom.interface';

/** One measured distance of the ruler: a line from a to b (plan space) with the label in its middle. */
export interface RulerMark {
	a: Vec2;
	b: Vec2;
	/** short ticks across the line at its ends (plan space), empty for the "to the wall" lines */
	ticks: [Vec2, Vec2][];
	length: number;
}

/** Walls of the plan as segments: the exterior contour, then the interior walls. */
export function wallSegments(project: VroomProject): [Vec2, Vec2][] {
	const points = contourPoints(project);
	const list: [Vec2, Vec2][] = [];
	for (let i = 0; i < project.walls.length && i + 1 < points.length; i++) list.push([points[i], points[i + 1]]);
	for (const w of project.inner) list.push([{ x: w.x1, z: w.z1 }, { x: w.x2, z: w.z2 }]);
	return list;
}

function insidePolygon(p: Vec2, polygon: Vec2[]): boolean {
	let inside = false;
	for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
		const a = polygon[i];
		const b = polygon[j];
		if (a.z > p.z !== b.z > p.z && p.x < ((b.x - a.x) * (p.z - a.z)) / (b.z - a.z) + a.x) inside = !inside;
	}
	return inside;
}

/**
 * The ruler of the wall tool (Ruler.cs of VRoom). While the mouse looks for the place of a new wall it shows how
 * far that place is: on a wall, the metres to the nearest corner or joint on both sides; in the open, the metres
 * to the first wall to the left and below.
 */
export function rulerAt(project: VroomProject, p: Vec2): RulerMark[] {
	const segments = wallSegments(project);
	for (const wall of segments) {
		if (distanceToSegment(p, wall[0], wall[1]) <= 0.02) return measureAlong(project, p, wall, segments);
	}

	const marks: RulerMark[] = [];
	for (const direction of [{ x: -1, z: 0 }, { x: 0, z: -1 }]) {
		const mark = measureTo(p, direction, segments);
		if (mark) marks.push(mark);
	}
	return marks;
}

function measureAlong(project: VroomProject, p: Vec2, wall: [Vec2, Vec2], segments: [Vec2, Vec2][]): RulerMark[] {
	const length = Math.hypot(wall[1].x - wall[0].x, wall[1].z - wall[0].z);
	if (length < 1e-6) return [];
	const dir = { x: (wall[1].x - wall[0].x) / length, z: (wall[1].z - wall[0].z) / length };
	const at = (p.x - wall[0].x) * dir.x + (p.z - wall[0].z) * dir.z;
	let before = 0;
	let after = length;
	for (const seg of segments) {
		for (const end of seg) {
			if (distanceToSegment(end, wall[0], wall[1]) > 0.2) continue;
			const t = (end.x - wall[0].x) * dir.x + (end.z - wall[0].z) * dir.z;
			if (t < at - 0.02 && t > before) before = t;
			if (t > at + 0.02 && t < after) after = t;
		}
	}

	let side = { x: -dir.z, z: dir.x };
	// the ruler lies on the side of the wall that faces the inside of the apartment
	const points = contourPoints(project);
	if (project.closed && !insidePolygon({ x: p.x + side.x * 0.35, z: p.z + side.z * 0.35 }, points.slice(0, -1))) {
		side = { x: -side.x, z: -side.z };
	}

	const marks: RulerMark[] = [];
	for (const t of [before, after]) {
		const distance = Math.abs(at - t);
		if (distance < 0.03) continue;
		const other = { x: wall[0].x + dir.x * t, z: wall[0].z + dir.z * t };
		const shift = (q: Vec2, k: number): Vec2 => ({ x: q.x + side.x * k, z: q.z + side.z * k });
		marks.push({
			a: shift(p, 0.3),
			b: shift(other, 0.3),
			ticks: [
				[other, shift(other, 0.42)],
				[p, shift(p, 0.42)],
			],
			length: distance,
		});
	}
	return marks;
}

function measureTo(p: Vec2, direction: Vec2, segments: [Vec2, Vec2][]): RulerMark | null {
	let best = Infinity;
	for (const [a, b] of segments) {
		const e = { x: b.x - a.x, z: b.z - a.z };
		const denom = direction.x * e.z - direction.z * e.x;
		if (Math.abs(denom) < 1e-5) continue;
		const d = { x: a.x - p.x, z: a.z - p.z };
		const t = (d.x * e.z - d.z * e.x) / denom;
		const u = (d.x * direction.z - d.z * direction.x) / denom;
		if (t > 0.02 && t < best && u >= 0 && u <= 1) best = t;
	}
	if (!Number.isFinite(best)) return null;
	return { a: p, b: { x: p.x + direction.x * best, z: p.z + direction.z * best }, ticks: [], length: best };
}
