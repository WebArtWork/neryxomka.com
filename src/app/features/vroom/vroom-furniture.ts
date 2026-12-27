/**
 * The rules of placing furniture, ported from ApartmentWallBuilder.Furniture.cs of VRoom: the footprint of a piece,
 * what it may not stand in (walls, the swing of a door, the front of a window, another piece), the grid and the
 * wall snap, hanging on a wall and the edits (put, move, turn, lift, delete). Pure: no Angular, no Three.js.
 *
 * Plan space is Unity's (x, z on the ground, y up). A piece stands with the middle of its model at (x, z) and the
 * bottom of the model at y; `angle` is the Unity yaw: the front of the model (local +z) looks along
 * (sin angle, cos angle).
 */
import { Vec2, contourPoints, doorLeafDir, innerEnds, openingSpan } from './vroom-geometry';
import { VROOM_WALL_THICKNESS, VroomPiece, VroomProject } from './vroom.interface';
import { EditResult, opsOf, snapPoint, wallCount, wallLine } from './vroom-walls';

/** The footprint and the height of a model, metres. The model's middle is at the piece's (x, z), its bottom at y. */
export interface PieceBox {
	w: number;
	d: number;
	h: number;
}

/** Looks the box of a model up by its url; null while the model is not loaded. */
export type SizeOf = (url: string) => PieceBox | null;

/** Used for a piece whose model is not loaded yet. */
export const FALLBACK_BOX: PieceBox = { w: 0.6, d: 0.6, h: 0.8 };
/** The highest a piece may hang above the floor. */
export const MAX_HANG = 2.5;
/** Where a piece hangs when it is put on a wall. */
export const HANG_HEIGHT = 1.4;
/** A hung piece clings to the height of another within this distance. */
export const MAGNET = 0.03;
/** A piece above this is hung (on a wall). */
export const HUNG_FROM = 0.05;

const deg = Math.PI / 180;
const round2 = (v: number): number => Math.round(v * 100) / 100;
const round3 = (v: number): number => Math.round(v * 1000) / 1000;
const clamp = (v: number, min: number, max: number): number => Math.min(Math.max(v, min), max);
export const repeat360 = (v: number): number => ((v % 360) + 360) % 360;

const boxOf = (sizeOf: SizeOf, url: string): PieceBox => sizeOf(url) ?? FALLBACK_BOX;
const cm = (v: number): string => v.toFixed(2);

// ------------------------------------------------------------------ geometry

/** The four corners of a piece on the floor. */
export function footprint(piece: VroomPiece, box: PieceBox): Vec2[] {
	const c = Math.cos(piece.angle * deg);
	const s = Math.sin(piece.angle * deg);
	const at = (lx: number, lz: number): Vec2 => ({ x: piece.x + lx * c + lz * s, z: piece.z - lx * s + lz * c });
	const hw = box.w / 2;
	const hd = box.d / 2;
	return [at(-hw, -hd), at(hw, -hd), at(hw, hd), at(-hw, hd)];
}

/** A wall as a box: its line widened by `half` on both sides and lengthened by `half` at both ends. */
function wallBox(a: Vec2, b: Vec2, half: number): Vec2[] | null {
	const dx = b.x - a.x;
	const dz = b.z - a.z;
	const len = Math.hypot(dx, dz);
	if (len < 1e-3) return null;
	const dir = { x: dx / len, z: dz / len };
	const side = { x: -dir.z * half, z: dir.x * half };
	const a2 = { x: a.x - dir.x * half, z: a.z - dir.z * half };
	const b2 = { x: b.x + dir.x * half, z: b.z + dir.z * half };
	return [
		{ x: a2.x + side.x, z: a2.z + side.z },
		{ x: b2.x + side.x, z: b2.z + side.z },
		{ x: b2.x - side.x, z: b2.z - side.z },
		{ x: a2.x - side.x, z: a2.z - side.z },
	];
}

function project1(poly: Vec2[], ax: number, az: number): [number, number] {
	let min = Infinity;
	let max = -Infinity;
	for (const p of poly) {
		const d = p.x * ax + p.z * az;
		min = Math.min(min, d);
		max = Math.max(max, d);
	}
	return [min, max];
}

/** Two convex polygons overlap (touching does not count). */
export function overlap(a: Vec2[], b: Vec2[]): boolean {
	for (const poly of [a, b]) {
		for (let i = 0; i < poly.length; i++) {
			const p = poly[i];
			const q = poly[(i + 1) % poly.length];
			let ax = -(q.z - p.z);
			let az = q.x - p.x;
			const len = Math.hypot(ax, az);
			if (len < 1e-4) continue;
			ax /= len;
			az /= len;
			const [min1, max1] = project1(a, ax, az);
			const [min2, max2] = project1(b, ax, az);
			if (max1 <= min2 + 0.005 || max2 <= min1 + 0.005) return false;
		}
	}
	return true;
}

function insidePolygon(p: Vec2, poly: Vec2[]): boolean {
	let inside = false;
	for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
		const a = poly[i];
		const b = poly[j];
		if (a.z > p.z !== b.z > p.z && p.x < ((b.x - a.x) * (p.z - a.z)) / (b.z - a.z) + a.x) inside = !inside;
	}
	return inside;
}

/** The corners of a closed contour (null while it is open: then the floor has no edge to keep in). */
function interior(project: VroomProject): Vec2[] | null {
	if (!project.closed) return null;
	const pts = contourPoints(project);
	if (pts.length <= 3) return null;
	return pts.slice(0, -1);
}

// ------------------------------------------------------------------ what a piece may not stand in

/** A volume of the apartment a piece may not overlap: a footprint between two heights. */
export interface Blocker {
	poly: Vec2[];
	y0: number;
	y1: number;
	reason: string;
}

/**
 * The walls (the whole wall, doorways included), the swing of every door (a door must open) and the strip in front
 * of every window (a tall piece would block the light and the sash).
 */
export function blockers(project: VroomProject): Blocker[] {
	const list: Blocker[] = [];
	const points = contourPoints(project);

	for (const kind of [1, 2] as const) {
		for (let i = 0; i < wallCount(project, kind); i++) {
			// an interior wall is drawn up to the exterior wall it stops short of
			const [a, b] = kind === 2 ? innerEnds(project, points, project.inner[i]) : wallLine(project, kind, i);
			const half = (kind === 2 ? project.inner[i].thickness : VROOM_WALL_THICKNESS) / 2;
			const height = kind === 2 ? project.inner[i].height : project.walls[i].height;
			const poly = wallBox(a, b, half);
			if (poly) list.push({ poly, y0: 0, y1: Math.max(height, 0.1), reason: 'Тут стіна.' });
		}
	}

	for (const kind of [1, 2] as const) {
		for (let i = 0; i < wallCount(project, kind); i++) {
			const [a, b] = wallLine(project, kind, i);
			const len = Math.hypot(b.x - a.x, b.z - a.z);
			if (len < 1e-3) continue;
			const dir = { x: (b.x - a.x) / len, z: (b.z - a.z) / len };
			const half = (kind === 2 ? project.inner[i].thickness : VROOM_WALL_THICKNESS) / 2;

			for (const op of opsOf(project, kind, i)) {
				const [p0, p1] = openingSpan(a, b, op);
				if (op.window) {
					const n = { x: -dir.z * (half + 0.15), z: dir.x * (half + 0.15) };
					list.push({
						poly: [
							{ x: p0.x + n.x, z: p0.z + n.z },
							{ x: p1.x + n.x, z: p1.z + n.z },
							{ x: p1.x - n.x, z: p1.z - n.z },
							{ x: p0.x - n.x, z: p0.z - n.z },
						],
						y0: op.sill,
						y1: op.sill + op.height,
						reason: 'Меблі закривають вікно.',
					});
				} else {
					// the leaf sweeps a quarter circle around the hinge, to the side the door opens to
					const hinge = op.hingeEnd ? p1 : p0;
					const poly: Vec2[] = [hinge];
					for (let angle = 0; angle <= 90; angle += 15) {
						const leaf = doorLeafDir(op, dir, angle);
						poly.push({ x: hinge.x + leaf.x * op.width, z: hinge.z + leaf.z * op.width });
					}
					list.push({ poly, y0: 0, y1: op.height, reason: 'Двері не відчинятимуться: залиште місце.' });
				}
			}
		}
	}

	return list;
}

/** Do two pieces share some height above the floor? (Only then can they be in each other's way.) */
function sameHeight(a0: number, a1: number, b0: number, b1: number): boolean {
	return a0 < b1 - 0.02 && b0 < a1 - 0.02;
}

/**
 * Why a piece may not stand where it is, or null when it may: inside the apartment, clear of the walls, of the
 * swing of the doors and the windows, and of other furniture. `skip` is the index of the piece itself.
 */
export function standIssue(project: VroomProject, piece: VroomPiece, skip: number | null, sizeOf: SizeOf): string | null {
	const box = boxOf(sizeOf, piece.url);
	const area = footprint(piece, box);
	const poly = interior(project);

	if (poly) {
		for (const corner of area) if (!insidePolygon(corner, poly)) return 'Меблі виходять за межі квартири.';
	}

	const y0 = piece.y;
	const y1 = piece.y + box.h;
	for (const blocker of blockers(project)) {
		if (sameHeight(y0, y1, blocker.y0, blocker.y1) && overlap(area, blocker.poly)) return blocker.reason;
	}

	for (let i = 0; i < project.furniture.length; i++) {
		if (i === skip) continue;
		const other = project.furniture[i];
		const ob = boxOf(sizeOf, other.url);
		// a piece hung high on a wall passes over the low ones, and the other way round
		if (!sameHeight(y0, y1, other.y, other.y + ob.h)) continue;
		if (overlap(area, footprint(other, ob))) return 'Тут уже стоять інші меблі.';
	}

	return null;
}

// ------------------------------------------------------------------ snapping

/** The grid of the plan (5 cm), the same as the walls use. */
export const snapToGrid = snapPoint;

/** A piece snapped to a wall: where it stands and the yaw that turns its back to the wall. */
export interface WallSnap {
	pos: Vec2;
	yaw: number;
}

/**
 * The Sims way: near a wall the piece turns its back to it, its front looks into the room, and it stands flush.
 * `cursor` is where the pointer is on the floor; null when no wall is near enough.
 */
export function wallSnap(project: VroomProject, box: PieceBox, cursor: Vec2): WallSnap | null {
	const reach = box.d / 2 + 0.45;
	let best = Infinity;
	let found: { a: Vec2; dir: Vec2; n: Vec2; t: number; half: number } | null = null;

	const consider = (a: Vec2, b: Vec2, half: number): void => {
		const dx = b.x - a.x;
		const dz = b.z - a.z;
		const len = Math.hypot(dx, dz);
		if (len < 0.3) return;
		const dir = { x: dx / len, z: dz / len };
		const t = (cursor.x - a.x) * dir.x + (cursor.z - a.z) * dir.z;
		if (t < 0 || t > len) return;
		const q = { x: a.x + dir.x * t, z: a.z + dir.z * t };
		const off = { x: cursor.x - q.x, z: cursor.z - q.z };
		const gap = Math.hypot(off.x, off.z) - half;
		if (gap > reach || gap >= best) return;
		let n = { x: -dir.z, z: dir.x };
		if (n.x * off.x + n.z * off.z < 0) n = { x: -n.x, z: -n.z };
		best = gap;
		found = { a, dir, n, t, half };
	};

	const pts = contourPoints(project);
	for (let i = 0; i < project.walls.length && i + 1 < pts.length; i++) consider(pts[i], pts[i + 1], VROOM_WALL_THICKNESS / 2);
	for (const w of project.inner) consider({ x: w.x1, z: w.z1 }, { x: w.x2, z: w.z2 }, w.thickness / 2);
	if (!found) return null;

	const { a, dir, n, t, half } = found as { a: Vec2; dir: Vec2; n: Vec2; t: number; half: number };
	const surface = { x: a.x + dir.x * t + n.x * (half + 0.01), z: a.z + dir.z * t + n.z * (half + 0.01) };
	// the back of the piece (local -z) touches the wall: the middle stands d / 2 in front of the surface
	return {
		pos: { x: surface.x + n.x * (box.d / 2), z: surface.z + n.z * (box.d / 2) },
		yaw: Math.atan2(n.x, n.z) / deg,
	};
}

/** Near the height of another hung piece the height clings to it (3 cm): two cabinets can hang on one line. */
export function magnetHeight(project: VroomProject, skip: number | null, y: number): number {
	let best = MAGNET;
	let result = y;
	project.furniture.forEach((other, i) => {
		if (i === skip || other.y < HUNG_FROM) return;
		if (Math.abs(other.y - y) < best) {
			best = Math.abs(other.y - y);
			result = other.y;
		}
	});
	return round2(result);
}

/**
 * The piece cannot go through a wall: of the places between the last good one and the target it takes the nearest one
 * where the piece may stand (it slides along the wall). Null when there is none.
 */
export function slideAlong(
	project: VroomProject,
	piece: VroomPiece,
	from: VroomPiece,
	skip: number | null,
	sizeOf: SizeOf,
): VroomPiece | null {
	const target = { x: piece.x, z: piece.z };
	let best: VroomPiece | null = null;
	let bestDistance = Infinity;

	const attempt = (x: number, z: number): void => {
		const candidate = { ...piece, x, z };
		if (standIssue(project, candidate, skip, sizeOf)) return;
		const d = (target.x - x) ** 2 + (target.z - z) ** 2;
		if (!best || d < bestDistance) {
			best = candidate;
			bestDistance = d;
		}
	};

	attempt(target.x, from.z); // keep moving along one axis
	attempt(from.x, target.z); // or along the other
	let lo = 0;
	let hi = 1; // or stop at the wall on the straight line
	for (let i = 0; i < 10; i++) {
		const mid = (lo + hi) / 2;
		const probe = { ...piece, x: from.x + (target.x - from.x) * mid, z: from.z + (target.z - from.z) * mid };
		if (standIssue(project, probe, skip, sizeOf)) hi = mid;
		else lo = mid;
	}
	attempt(from.x + (target.x - from.x) * lo, from.z + (target.z - from.z) * lo);
	return best;
}

// ------------------------------------------------------------------ edits

function withFurniture(project: VroomProject, furniture: VroomPiece[]): VroomProject {
	return { ...project, furniture };
}

export function normalizePiece(piece: VroomPiece): VroomPiece {
	return {
		title: piece.title,
		url: piece.url,
		x: round3(piece.x),
		y: round2(clamp(piece.y, 0, MAX_HANG)),
		z: round3(piece.z),
		angle: Math.round(repeat360(piece.angle) * 100) / 100,
	};
}

/** Puts a new piece down. */
export function addPiece(project: VroomProject, piece: VroomPiece, sizeOf: SizeOf): EditResult {
	const issue = standIssue(project, piece, null, sizeOf);
	if (issue) return { error: `Сюди не можна: ${issue}` };
	return {
		project: withFurniture(project, [...project.furniture, normalizePiece(piece)]),
		message: `«${piece.title}» поставлено.`,
	};
}

/** Moves (and turns, and lifts) a placed piece. */
export function replacePiece(
	project: VroomProject,
	index: number,
	piece: VroomPiece,
	sizeOf: SizeOf,
	message = 'Переміщено.',
): EditResult {
	if (!project.furniture[index]) return { error: 'Меблі не знайдено.' };
	const issue = standIssue(project, piece, index, sizeOf);
	if (issue) return { error: `Сюди не можна: ${issue}` };
	const furniture = project.furniture.slice();
	furniture[index] = normalizePiece(piece);
	return { project: withFurniture(project, furniture), message };
}

export function turnPiece(project: VroomProject, index: number, angle: number, sizeOf: SizeOf): EditResult {
	const piece = project.furniture[index];
	if (!piece) return { error: 'Меблі не знайдено.' };
	const turned = { ...piece, angle: repeat360(angle) };
	const issue = standIssue(project, turned, index, sizeOf);
	if (issue) return { error: `Так не повернути: ${issue}` };
	const furniture = project.furniture.slice();
	furniture[index] = normalizePiece(turned);
	return { project: withFurniture(project, furniture), message: `Кут: ${Math.round(repeat360(angle))}°.` };
}

/** Sets the height above the floor (0 to 2.5 m). */
export function setPieceHeight(project: VroomProject, index: number, y: number, sizeOf: SizeOf): EditResult {
	const piece = project.furniture[index];
	if (!piece) return { error: 'Меблі не знайдено.' };
	const height = round2(clamp(y, 0, MAX_HANG));
	const lifted = { ...piece, y: height };
	const issue = standIssue(project, lifted, index, sizeOf);
	if (issue) return { error: `Так не підняти: ${issue}` };
	const furniture = project.furniture.slice();
	furniture[index] = normalizePiece(lifted);
	return { project: withFurniture(project, furniture), message: `Висота над підлогою: ${cm(height)} м.` };
}

export function liftPiece(project: VroomProject, index: number, delta: number, sizeOf: SizeOf): EditResult {
	const piece = project.furniture[index];
	if (!piece) return { error: 'Меблі не знайдено.' };
	return setPieceHeight(project, index, piece.y + delta, sizeOf);
}

export function deletePiece(project: VroomProject, index: number): EditResult {
	const piece = project.furniture[index];
	if (!piece) return { error: 'Меблі не знайдено.' };
	return {
		project: withFurniture(
			project,
			project.furniture.filter((_, i) => i !== index),
		),
		message: `«${piece.title}» видалено.`,
	};
}

export function clearFurniture(project: VroomProject): EditResult {
	if (!project.furniture.length) return { error: 'Меблів немає.' };
	return { project: withFurniture(project, []), message: 'Усі меблі прибрано.' };
}

/**
 * Hangs a piece on the nearest wall (flush against it, back to the wall, at 1.4 m or as high as it fits), or takes
 * a hung piece down to the floor again.
 */
export function toggleHang(project: VroomProject, index: number, sizeOf: SizeOf): EditResult {
	const piece = project.furniture[index];
	if (!piece) return { error: 'Меблі не знайдено.' };
	const box = boxOf(sizeOf, piece.url);

	if (piece.y > HUNG_FROM) {
		const down = { ...piece, y: 0 };
		const issue = standIssue(project, down, index, sizeOf);
		if (issue) return { error: `Не опустити: ${issue}` };
		const furniture = project.furniture.slice();
		furniture[index] = normalizePiece(down);
		return { project: withFurniture(project, furniture), message: 'Знято зі стіни.' };
	}

	const snap = wallSnap(project, box, { x: piece.x, z: piece.z });
	if (!snap) return { error: 'Підсуньте меблі ближче до стіни, щоб їх повісити.' };
	const height = clamp(HANG_HEIGHT, 0, Math.max(0, MAX_HANG - box.h));
	const hung = { ...piece, x: snap.pos.x, z: snap.pos.z, y: height, angle: snap.yaw };
	const issue = standIssue(project, hung, index, sizeOf);
	if (issue) return { error: `Так не повісити: ${issue}` };
	const furniture = project.furniture.slice();
	furniture[index] = normalizePiece(hung);
	return {
		project: withFurniture(project, furniture),
		message: `Повішено на стіну на висоті ${cm(height)} м. Кнопки «Нижче» і «Вище» змінюють висоту.`,
	};
}

/** The other hung pieces, for the spirit level: their index, height and whether they hang at the same height as `y`. */
export function levelMates(project: VroomProject, skip: number | null, y: number): { index: number; y: number; same: boolean }[] {
	const list: { index: number; y: number; same: boolean }[] = [];
	project.furniture.forEach((p, index) => {
		if (index === skip || p.y < HUNG_FROM) return;
		list.push({ index, y: p.y, same: Math.abs(p.y - y) < 0.015 });
	});
	return list;
}
