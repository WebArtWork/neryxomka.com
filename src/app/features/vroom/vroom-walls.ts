/**
 * Editing the walls of a VRoom project, ported from the Unity app (ApartmentWallBuilder.cs, .Plan2D.cs,
 * .Inner.cs, .Openings.cs, .Rooms.cs, .History.cs). Every function is pure: it takes a project and returns
 * a changed copy, or an error message in Ukrainian (the same texts as VRoom). Plan space, metres.
 */
import { signal } from '@angular/core';
import { Vec2, contourGap, contourPoints, distance, distanceToSegment } from './vroom-geometry';
import { VroomInner, VroomOpening, VroomProject, VroomWall } from './vroom.interface';

export const SNAP_STEP = 0.05;
export const CLOSE_TOLERANCE = 0.15;
export const INNER_HEIGHT = 2.7;
export const INNER_THICKNESS = 0.15;
export const DOOR_HEIGHT = 2.1;
export const WINDOW_SILL = 0.9;
export const WINDOW_HEIGHT = 1.4;

/** 1 exterior wall, 2 interior wall (as in VRoom). */
export type WallKind = 1 | 2;

export type EditResult = { project: VroomProject; message: string } | { error: string };

export const isError = (r: EditResult): r is { error: string } => 'error' in r;

const deg = 180 / Math.PI;
const round = (v: number): number => Math.round(v * 10000) / 10000;
const snap = (v: number): number => round(Math.round(v / SNAP_STEP) * SNAP_STEP);
const f2 = (v: number): string => v.toFixed(2);
const repeat360 = (v: number): number => ((v % 360) + 360) % 360;
const clamp = (v: number, min: number, max: number): number => Math.min(Math.max(v, min), max);

/** 1 стіна, 2 стіни, 5 стін (Ukrainian plural). */
function wallsWord(n: number): string {
	const d = n % 10;
	const dd = n % 100;
	if (d === 1 && dd !== 11) return 'стіна';
	if (d >= 2 && d <= 4 && (dd < 12 || dd > 14)) return 'стіни';
	return 'стін';
}

export function cloneProject(p: VroomProject): VroomProject {
	return structuredClone(p);
}

export function snapPoint(p: Vec2): Vec2 {
	return { x: snap(p.x), z: snap(p.z) };
}

// ------------------------------------------------------------------ the exterior contour

/** Adds a wall to the end of the chain; the contour closes by itself when it comes back to the start. */
export function addWall(project: VroomProject, width: number, height: number, angle: number): EditResult {
	if (![width, height, angle].every(Number.isFinite)) return { error: 'Введи числа.' };
	if (width < 0.1 || width > 50 || height < 1 || height > 10 || angle < 30 || angle > 330) {
		return { error: 'Ширина 0.1–50, висота 1–10, кут 30–330 (270 = внутрішній кут назовні).' };
	}
	if (project.closed) return { error: 'Контур уже замкнено. Видали стіну, щоб його розімкнути.' };

	const p = cloneProject(project);
	p.walls.push({ width: round(width), height: round(height), angle: round(angle), openings: [] });

	if (p.walls.length >= 3 && contourGap(p) < CLOSE_TOLERANCE) {
		p.closed = true;
		return { project: p, message: `Контур замкнено: ${p.walls.length} ${wallsWord(p.walls.length)}.` };
	}

	return {
		project: p,
		message: `Стіну №${p.walls.length} побудовано. До початку контуру: ${f2(contourGap(p))} м. Вводь наступну.`,
	};
}

/** Closes the contour by pulling the last corner to the start (measurements a little off). */
export function closeContour(project: VroomProject): EditResult {
	if (project.closed || project.walls.length < 3) return { error: 'Для замикання потрібно щонайменше 3 стіни.' };
	const gap = contourGap(project);
	if (gap > 1.5) {
		return {
			error: `До початку ще ${f2(gap)} м: контур не замикається. Перевір довжини й кути (внутрішній кут назовні = 270).`,
		};
	}

	const p = cloneProject(project);
	p.closed = true;
	fitResized(project, p);
	return { project: p, message: `Контур замкнено, останній кут підтягнуто на ${f2(gap)} м.` };
}

/** Removes the last wall of the chain (the contour opens). */
export function removeLastWall(project: VroomProject): EditResult {
	if (!project.walls.length) return { error: 'Стін ще немає.' };
	const p = cloneProject(project);
	p.walls.pop();
	p.closed = false;
	return { project: p, message: 'Останню стіну прибрано.' };
}

/**
 * Moves corner j and rewrites every wall's width and corner angle so that all other corners stay where
 * they are (MoveCorner of the 2D plan). Returns null when a wall would shrink to nothing.
 */
export function moveCorner(project: VroomProject, j: number, position: Vec2): VroomProject | null {
	const n = project.walls.length;
	if (!n) return null;
	const pts = contourPoints(project).map((pt) => ({ ...pt }));
	pts[j] = position;
	if (project.closed) {
		if (j === 0) pts[n] = position;
		if (j === n) pts[0] = position;
	}

	for (let i = 0; i < n; i++) if (distance(pts[i], pts[i + 1]) < 0.1) return null;

	const dirs = pts.slice(0, n).map((pt, i) => {
		const len = distance(pt, pts[i + 1]);
		return { x: (pts[i + 1].x - pt.x) / len, z: (pts[i + 1].z - pt.z) / len };
	});
	const signed = (a: Vec2, b: Vec2): number => Math.atan2(a.x * b.z - a.z * b.x, a.x * b.x + a.z * b.z) * deg;

	const p = cloneProject(project);
	for (let i = 0; i < n; i++) {
		const wall = p.walls[i];
		wall.width = round(distance(pts[i], pts[i + 1]));
		if (i < n - 1) wall.angle = round(repeat360(180 - signed(dirs[i], dirs[i + 1])));
		else if (project.closed) wall.angle = round(repeat360(180 - signed(dirs[n - 1], dirs[0])));
	}

	p.ox = round(pts[0].x);
	p.oz = round(pts[0].z);
	p.h0 = round(Math.atan2(dirs[0].z, dirs[0].x) * deg);
	return p;
}

/** Applies typed numbers to exterior wall i; a closed contour that no longer meets opens. */
export function updateWall(
	project: VroomProject,
	i: number,
	width: number,
	height: number,
	angle: number,
): EditResult {
	if (!project.walls[i]) return { error: 'Стіну не знайдено.' };
	if (![width, height, angle].every(Number.isFinite)) return { error: 'Введи числа.' };
	if (width < 0.1 || width > 50 || height < 1 || height > 10 || angle < 30 || angle > 330) {
		return { error: 'Ширина 0.1–50, висота 1–10, кут 30–330.' };
	}

	const p = cloneProject(project);
	p.walls[i] = { ...p.walls[i], width: round(width), height: round(height), angle: round(angle) };
	let message = `Стіну №${i + 1} змінено.`;
	// the last corner of a closed contour may have been pulled to the start: only a new shape can open it
	const reshaped = p.walls[i].width !== project.walls[i].width || p.walls[i].angle !== project.walls[i].angle;
	if (p.closed && reshaped) {
		const gap = contourGap(p);
		if (gap >= CLOSE_TOLERANCE) {
			p.closed = false;
			message += ` Контур розімкнувся, до початку ${f2(gap)} м: підправ сусідні стіни або натисни «Замкнути».`;
		}
	}

	if (fitResized(project, p)) message += ' Двері чи вікна, що не вміщуються, прибрано.';
	return { project: p, message };
}

/**
 * Drops the openings that no longer fit in the walls whose length changed between `before` and `after` (which is
 * edited in place). The walls of both must be the same ones. Returns true when an opening was dropped.
 */
export function fitResized(before: VroomProject, after: VroomProject): boolean {
	let dropped = false;
	for (const kind of [1, 2] as const) {
		for (let i = 0; i < Math.min(wallCount(before, kind), wallCount(after, kind)); i++) {
			const length = distance(...wallLine(after, kind, i));
			if (Math.abs(length - distance(...wallLine(before, kind, i))) < 0.001) continue;
			const wall = kind === 1 ? after.walls[i] : after.inner[i];
			const fitting = fitOpenings(wall.openings, length);
			if (fitting.length === (wall.openings ?? []).length) continue;
			wall.openings = fitting;
			dropped = true;
		}
	}
	return dropped;
}

export function deleteWall(project: VroomProject, i: number): EditResult {
	if (!project.walls[i]) return { error: 'Стіну не знайдено.' };
	const p = cloneProject(project);
	p.walls.splice(i, 1);
	p.closed = false;
	return { project: p, message: 'Стіну видалено. Контур розімкнено.' };
}

// ------------------------------------------------------------------ interior walls

export function addInner(project: VroomProject, a: Vec2, b: Vec2): EditResult {
	if (distance(a, b) < 0.2) return { error: 'Стіна закоротка.' };
	const p = cloneProject(project);
	p.inner.push({
		x1: round(a.x),
		z1: round(a.z),
		x2: round(b.x),
		z2: round(b.z),
		height: INNER_HEIGHT,
		thickness: INNER_THICKNESS,
		openings: [],
	});
	return { project: p, message: `Стіну додано: ${f2(distance(a, b))} м.` };
}

/** Moves one end of an interior wall (null when the wall would get shorter than 20 cm). */
export function moveInnerEnd(project: VroomProject, i: number, end: 0 | 1, pt: Vec2): VroomProject | null {
	const w = project.inner[i];
	if (!w) return null;
	const other = end === 0 ? { x: w.x2, z: w.z2 } : { x: w.x1, z: w.z1 };
	if (distance(pt, other) < 0.2) return null;
	const p = cloneProject(project);
	const nw = p.inner[i];
	if (end === 0) {
		nw.x1 = round(pt.x);
		nw.z1 = round(pt.z);
	} else {
		nw.x2 = round(pt.x);
		nw.z2 = round(pt.z);
	}
	return p;
}

export function innerLength(w: VroomInner): number {
	return Math.hypot(w.x2 - w.x1, w.z2 - w.z1);
}

/** Applies typed numbers to interior wall i: the start stays, the end moves along the wall. */
export function updateInner(
	project: VroomProject,
	i: number,
	length: number,
	height: number,
	thickness: number,
): EditResult {
	const w = project.inner[i];
	if (!w) return { error: 'Стіну не знайдено.' };
	if (![length, height, thickness].every(Number.isFinite)) return { error: 'Введи числа.' };
	if (length < 0.2 || length > 50 || height < 1 || height > 10 || thickness < 0.05 || thickness > 1) {
		return { error: 'Довжина 0.2–50, висота 1–10, товщина 0.05–1.' };
	}

	const len = innerLength(w) || 1;
	const dx = (w.x2 - w.x1) / len;
	const dz = (w.z2 - w.z1) / len;
	const p = cloneProject(project);
	p.inner[i] = {
		...w,
		x2: round(w.x1 + dx * length),
		z2: round(w.z1 + dz * length),
		height: round(height),
		thickness: round(thickness),
		openings: fitOpenings(w.openings, length),
	};
	return { project: p, message: 'Стіну змінено.' };
}

export function deleteInner(project: VroomProject, i: number): EditResult {
	if (!project.inner[i]) return { error: 'Стіну не знайдено.' };
	const p = cloneProject(project);
	p.inner.splice(i, 1);
	return { project: p, message: 'Стіну видалено.' };
}

export function clearInner(project: VroomProject): EditResult {
	if (!project.inner.length) return { error: 'Внутрішніх стін немає.' };
	const p = cloneProject(project);
	p.inner = [];
	return { project: p, message: 'Внутрішні стіни прибрано.' };
}

/** The openings that still fit in a wall resized to this length. */
export function fitOpenings(ops: VroomOpening[] | undefined, length: number): VroomOpening[] {
	return (ops ?? []).filter((op) => op.pos - op.width / 2 >= 0.05 && op.pos + op.width / 2 <= length - 0.05);
}

/**
 * Where a wall end lands (SnapWallPoint): a nearly horizontal or vertical line from origin becomes
 * exact; then the point is drawn to a corner or a wall end, or onto a wall; otherwise to the 5 cm grid.
 * tol is the pick distance in metres. kind: 0 grid, 1 corner or wall end, 2 on a wall.
 */
export function snapWallPoint(
	project: VroomProject,
	raw: Vec2,
	origin: Vec2 | null,
	skipInner: number,
	tol: number,
): { point: Vec2; kind: 0 | 1 | 2 } {
	let p = raw;
	let axis: Vec2 | null = null;

	if (origin) {
		const d = { x: raw.x - origin.x, z: raw.z - origin.z };
		if (Math.hypot(d.x, d.z) > 0.05) {
			const ang = Math.atan2(d.z, d.x) * deg;
			const q = Math.round(ang / 90) * 90;
			const delta = Math.abs(((ang - q + 540) % 360) - 180);
			if (delta < 7) {
				const quarter = (((Math.round(q / 90) % 4) + 4) % 4) as 0 | 1 | 2 | 3;
				axis = [
					{ x: 1, z: 0 },
					{ x: 0, z: 1 },
					{ x: -1, z: 0 },
					{ x: 0, z: -1 },
				][quarter];
				const t = Math.round((d.x * axis.x + d.z * axis.z) / SNAP_STEP) * SNAP_STEP;
				p = { x: round(origin.x + axis.x * t), z: round(origin.z + axis.z * t) };
			}
		}
	}

	if (!axis) p = snapPoint(p);

	const pts = contourPoints(project);
	const segs: [Vec2, Vec2][] = [];
	const verts: Vec2[] = [];
	for (let i = 0; i + 1 < pts.length; i++) {
		segs.push([pts[i], pts[i + 1]]);
		verts.push(pts[i]);
	}
	project.inner.forEach((w, i) => {
		if (i === skipInner) return;
		const a = { x: w.x1, z: w.z1 };
		const b = { x: w.x2, z: w.z2 };
		segs.push([a, b]);
		verts.push(a, b);
	});

	let bestV = tol;
	let vertex: Vec2 | null = null;
	for (const v of verts) {
		if (origin && distance(v, origin) < 0.05) continue;
		if (axis && origin) {
			const off = Math.abs((v.x - origin.x) * axis.z - (v.z - origin.z) * axis.x);
			if (off > tol) continue;
		}
		const dist = distance(v, p);
		if (dist < bestV) {
			bestV = dist;
			vertex = v;
		}
	}
	if (vertex) return { point: { ...vertex }, kind: 1 };

	let bestS = tol;
	let onWall: Vec2 | null = null;
	for (const [a, b] of segs) {
		let hit: Vec2;
		if (axis && origin) {
			const e = { x: b.x - a.x, z: b.z - a.z };
			const denom = axis.x * e.z - axis.z * e.x;
			if (Math.abs(denom) < 1e-4) continue;
			const dd = { x: a.x - origin.x, z: a.z - origin.z };
			const t = (dd.x * e.z - dd.z * e.x) / denom;
			const u = (dd.x * axis.z - dd.z * axis.x) / denom;
			if (u < 0 || u > 1 || t < 0.05) continue;
			hit = { x: origin.x + axis.x * t, z: origin.z + axis.z * t };
		} else {
			const ab = { x: b.x - a.x, z: b.z - a.z };
			const len2 = ab.x * ab.x + ab.z * ab.z;
			const t = len2 < 1e-6 ? 0 : clamp(((p.x - a.x) * ab.x + (p.z - a.z) * ab.z) / len2, 0, 1);
			hit = { x: a.x + ab.x * t, z: a.z + ab.z * t };
		}
		const dist = distance(hit, p);
		if (dist < bestS) {
			bestS = dist;
			onWall = hit;
		}
	}
	if (onWall) return { point: { x: round(onWall.x), z: round(onWall.z) }, kind: 2 };

	return { point: p, kind: 0 };
}

// ------------------------------------------------------------------ doors and windows

export function wallCount(project: VroomProject, kind: WallKind): number {
	return kind === 2 ? project.inner.length : project.walls.length;
}

export function wallLine(project: VroomProject, kind: WallKind, i: number): [Vec2, Vec2] {
	if (kind === 2) {
		const w = project.inner[i];
		return [
			{ x: w.x1, z: w.z1 },
			{ x: w.x2, z: w.z2 },
		];
	}
	const pts = contourPoints(project);
	return [pts[i], pts[i + 1]];
}

export function wallLength(project: VroomProject, kind: WallKind, i: number): number {
	const [a, b] = wallLine(project, kind, i);
	return distance(a, b);
}

export function wallHeight(project: VroomProject, kind: WallKind, i: number): number {
	return kind === 2 ? project.inner[i].height : project.walls[i].height;
}

export function opsOf(project: VroomProject, kind: WallKind, i: number): VroomOpening[] {
	const wall: VroomWall | VroomInner | undefined = kind === 2 ? project.inner[i] : project.walls[i];
	return wall?.openings ?? [];
}

function setOps(project: VroomProject, kind: WallKind, i: number, ops: VroomOpening[]): void {
	if (kind === 2) project.inner[i].openings = ops;
	else project.walls[i].openings = ops;
}

export function overlapsOthers(
	project: VroomProject,
	kind: WallKind,
	i: number,
	pos: number,
	width: number,
	skip: number,
): boolean {
	return opsOf(project, kind, i).some(
		(op, k) => k !== skip && Math.abs(op.pos - pos) < (op.width + width) / 2 - 0.001,
	);
}

/** What the next opening will be (the placing fields of VRoom). */
export interface OpeningTemplate {
	window: boolean;
	width: number;
	height: number;
	sill: number;
	hingeEnd: boolean;
	swingBack: boolean;
}

/** The opening a click at distance t along a wall would place, or why it does not fit (TryPlacement). */
export function tryPlacement(
	project: VroomProject,
	kind: WallKind,
	i: number,
	t: number,
	tpl: OpeningTemplate,
): { op: VroomOpening } | { error: string } {
	const w = tpl.width;
	const h = tpl.height;
	const sill = tpl.window ? tpl.sill : 0;
	if (![w, h, sill].every(Number.isFinite)) return { error: 'Введи розміри отвору числами.' };
	const wallH = wallHeight(project, kind, i);
	if (w < 0.3 || w > 6) return { error: 'Ширина отвору 0.3–6 м.' };
	if (sill < 0 || h < 0.3 || sill + h > wallH + 0.001) {
		return { error: `Отвір не вміщується по висоті: стіна ${wallH.toFixed(1)} м.` };
	}
	const len = wallLength(project, kind, i);
	if (w > len - 0.1) return { error: 'Стіна закоротка для такого отвору.' };
	const pos = round(clamp(snap(t), w / 2 + 0.05, len - w / 2 - 0.05));
	if (overlapsOthers(project, kind, i, pos, w, -1)) return { error: 'Тут уже є отвір.' };

	return {
		op: {
			pos,
			width: round(w),
			sill: round(sill),
			height: round(h),
			window: tpl.window,
			closed: false,
			hingeEnd: !tpl.window && tpl.hingeEnd,
			swingBack: !tpl.window && tpl.swingBack,
		},
	};
}

export function placeOpening(project: VroomProject, kind: WallKind, i: number, op: VroomOpening): EditResult {
	const p = cloneProject(project);
	setOps(p, kind, i, [...opsOf(p, kind, i), op]);
	return { project: p, message: `${op.window ? 'Вікно' : 'Двері'} додано: ${f2(op.width)} м.` };
}

/** Applies typed numbers to an opening (ApplySelectedOpening); flags are taken from `patch` as given. */
export function updateOpening(
	project: VroomProject,
	kind: WallKind,
	i: number,
	k: number,
	patch: Pick<VroomOpening, 'pos' | 'width' | 'sill' | 'height'> & Partial<VroomOpening>,
): EditResult {
	const old = opsOf(project, kind, i)[k];
	if (!old) return { error: 'Отвір не знайдено.' };
	const { pos, width: w, height: h } = patch;
	const sill = old.window ? patch.sill : 0;
	if (![pos, w, h, sill].every(Number.isFinite)) return { error: 'Введи числа.' };
	const wallH = wallHeight(project, kind, i);
	const len = wallLength(project, kind, i);
	if (w < 0.3 || w > 6) return { error: 'Ширина отвору 0.3–6 м.' };
	if (sill < 0 || h < 0.3 || sill + h > wallH + 0.001) {
		return { error: `Отвір не вміщується по висоті: стіна ${wallH.toFixed(1)} м.` };
	}
	if (pos - w / 2 < 0.05 || pos + w / 2 > len - 0.05) {
		return { error: `Отвір виходить за стіну: довжина ${f2(len)} м.` };
	}
	if (overlapsOthers(project, kind, i, pos, w, k)) return { error: 'Тут уже є інший отвір.' };

	const p = cloneProject(project);
	const ops = [...opsOf(p, kind, i)];
	ops[k] = {
		...old,
		closed: patch.closed ?? old.closed,
		hingeEnd: patch.hingeEnd ?? old.hingeEnd,
		swingBack: patch.swingBack ?? old.swingBack,
		pos: round(pos),
		width: round(w),
		sill: round(sill),
		height: round(h),
	};
	setOps(p, kind, i, ops);
	return { project: p, message: `${old.window ? 'Вікно' : 'Двері'} змінено.` };
}

/** Flips a door flag (open/closed, hinge side, swing side) without other checks. */
export function setDoorFlag(
	project: VroomProject,
	kind: WallKind,
	i: number,
	k: number,
	flag: 'closed' | 'hingeEnd' | 'swingBack',
	value: boolean,
): VroomProject {
	const p = cloneProject(project);
	const ops = [...opsOf(p, kind, i)];
	if (ops[k]) ops[k] = { ...ops[k], [flag]: value };
	setOps(p, kind, i, ops);
	return p;
}

export function deleteOpening(project: VroomProject, kind: WallKind, i: number, k: number): EditResult {
	const ops = opsOf(project, kind, i);
	if (!ops[k]) return { error: 'Отвір не знайдено.' };
	const p = cloneProject(project);
	setOps(
		p,
		kind,
		i,
		ops.filter((_, idx) => idx !== k),
	);
	return { project: p, message: `${ops[k].window ? 'Вікно' : 'Двері'} видалено.` };
}

export function clearOpenings(project: VroomProject): EditResult {
	const p = cloneProject(project);
	p.walls.forEach((w) => (w.openings = []));
	p.inner.forEach((w) => (w.openings = []));
	return { project: p, message: 'Двері та вікна прибрано.' };
}

/** The wall under a plan point within tol metres (interior first), and how far along it the point is. */
export function pickWall(
	project: VroomProject,
	pt: Vec2,
	tol: number,
): { kind: WallKind; index: number; t: number } | null {
	let best = tol;
	let found: { kind: WallKind; index: number } | null = null;
	project.inner.forEach((_, i) => {
		const [a, b] = wallLine(project, 2, i);
		const d = distanceToSegment(pt, a, b);
		if (d < best) {
			best = d;
			found = { kind: 2, index: i };
		}
	});
	const pts = contourPoints(project);
	for (let i = 0; i < project.walls.length && i + 1 < pts.length; i++) {
		const d = distanceToSegment(pt, pts[i], pts[i + 1]);
		if (d < best) {
			best = d;
			found = { kind: 1, index: i };
		}
	}
	if (!found) return null;
	const hit = found as { kind: WallKind; index: number };
	const [a, b] = wallLine(project, hit.kind, hit.index);
	const len = distance(a, b) || 1;
	const t = ((pt.x - a.x) * (b.x - a.x) + (pt.z - a.z) * (b.z - a.z)) / len;
	return { ...hit, t };
}

// ------------------------------------------------------------------ room names

export function addRoom(project: VroomProject, at: Vec2, name: string): EditResult {
	const clean = name.trim();
	if (!clean) return { error: 'Введи назву кімнати.' };
	const p = cloneProject(project);
	p.rooms.push({ x: round(at.x), z: round(at.z), name: clean.slice(0, 40) });
	return { project: p, message: `Кімнату «${clean}» додано.` };
}

export function moveRoom(project: VroomProject, i: number, at: Vec2): VroomProject {
	const p = cloneProject(project);
	if (p.rooms[i]) {
		p.rooms[i].x = round(at.x);
		p.rooms[i].z = round(at.z);
	}
	return p;
}

export function renameRoom(project: VroomProject, i: number, name: string): EditResult {
	const clean = name.trim();
	if (!project.rooms[i]) return { error: 'Кімнату не знайдено.' };
	if (!clean) return { error: 'Введи назву кімнати.' };
	const p = cloneProject(project);
	p.rooms[i].name = clean.slice(0, 40);
	return { project: p, message: 'Назву змінено.' };
}

export function deleteRoom(project: VroomProject, i: number): EditResult {
	if (!project.rooms[i]) return { error: 'Кімнату не знайдено.' };
	const p = cloneProject(project);
	p.rooms.splice(i, 1);
	return { project: p, message: 'Назву кімнати прибрано.' };
}

// ------------------------------------------------------------------ the ready apartment

// The 3A apartment by the sizes on its plan (LoadPlanLayout of VRoom): contour, interior walls, doors,
// windows and room names.
const FLAT_CONTOUR: [number, number, number][] = [
	[12.46, 2.7, 90],
	[6.43, 2.7, 270],
	[0.4, 1.1, 90],
	[1.68, 1.1, 90],
	[3.15, 1.1, 90],
	[0.57, 1.1, 270],
	[8.83, 2.7, 180],
	[1.98, 1.1, 90],
	[3.43, 1.1, 90],
	[1.1, 1.1, 270],
	[4.11, 2.7, 90],
];

const FLAT_WALLS: [number, number, number, number, number][] = [
	[0.0, 4.11, 9.71, 4.11, 0.15],
	[0.88, 4.11, 0.88, 7.54, 0.3],
	[6.09, 4.11, 6.09, 7.54, 0.15],
	[9.71, 4.11, 9.71, 6.43, 0.15],
	[9.71, 6.43, 12.46, 6.43, 0.3],
	[4.99, 0.0, 4.99, 4.11, 0.15],
	[6.87, 0.0, 6.87, 2.68, 0.15],
	[4.99, 2.68, 6.87, 2.68, 0.15],
	[9.71, 0.0, 9.71, 4.11, 0.15],
	[9.71, 1.75, 12.46, 1.75, 0.15],
	[9.71, 6.43, 9.71, 7.54, 0.3],
];

// wall kind, wall index, centre from the wall's start, width, window (1) or door (0)
const FLAT_OPENINGS: [WallKind, number, number, number, 0 | 1][] = [
	[1, 0, 8.6, 0.9, 0],
	[2, 5, 3.4, 0.9, 0],
	[2, 7, 0.7, 0.8, 0],
	[2, 0, 5.5, 0.9, 0],
	[2, 0, 8.65, 0.9, 0],
	[2, 8, 0.9, 0.7, 0],
	[2, 8, 2.95, 1.2, 0],
	[2, 1, 1.55, 0.8, 0],
	[2, 4, 0.5, 0.75, 0],
	[1, 10, 1.65, 1.2, 1],
	[1, 6, 7.11, 1.3, 1],
	[1, 6, 1.41, 1.8, 1],
	[1, 1, 4.6, 1.2, 1],
	[2, 1, 0.65, 0.9, 1],
	[2, 4, 1.3, 0.7, 1],
];

const FLAT_ROOMS: [number, number, string][] = [
	[2.5, 2.0, 'Вітальня'],
	[3.5, 5.8, 'Спальня'],
	[7.9, 5.8, 'Спальня'],
	[5.9, 1.3, 'Ванна'],
	[8.2, 1.4, 'Коридор'],
	[11.0, 0.9, 'Санвузол'],
	[11.0, 4.0, 'Кухня'],
	[-0.1, 5.8, 'Балкон'],
	[11.4, 7.3, 'Балкон'],
];

/** Replaces the walls, openings and room names with the 3A apartment (furniture and networks stay). */
export function loadPlanLayout(project: VroomProject): EditResult {
	const p = cloneProject(project);
	p.walls = FLAT_CONTOUR.map(([width, height, angle]) => ({ width, height, angle, openings: [] }));
	p.closed = true;
	p.ox = 0;
	p.oz = 0;
	p.h0 = 0;
	p.inner = FLAT_WALLS.map(([x1, z1, x2, z2, thickness]) => ({
		x1,
		z1,
		x2,
		z2,
		height: INNER_HEIGHT,
		thickness,
		openings: [],
	}));
	for (const [kind, wall, pos, width, win] of FLAT_OPENINGS) {
		const window = win === 1;
		const op: VroomOpening = {
			pos,
			width,
			sill: window ? WINDOW_SILL : 0,
			height: window ? WINDOW_HEIGHT : DOOR_HEIGHT,
			window,
			closed: false,
			hingeEnd: false,
			swingBack: false,
		};
		setOps(p, kind, wall, [...opsOf(p, kind, wall), op]);
	}
	p.rooms = FLAT_ROOMS.map(([x, z, name]) => ({ x, z, name }));
	return { project: p, message: 'Квартиру 3А побудовано: стіни, двері, вікна й назви кімнат.' };
}

/** Removes every wall, opening and room name (furniture and networks stay). */
export function clearWalls(project: VroomProject): EditResult {
	const p = cloneProject(project);
	p.walls = [];
	p.inner = [];
	p.rooms = [];
	p.closed = false;
	p.ox = 0;
	p.oz = 0;
	p.h0 = 0;
	return { project: p, message: 'Стіни прибрано.' };
}

// ------------------------------------------------------------------ history

const HISTORY_LIMIT = 100;

/** Undo and redo of whole projects (History.cs): push before every change. */
export class VroomHistory {
	private _undo: string[] = [];
	private _redo: string[] = [];
	/** the redo steps that the last push() removed */
	private _dropped: string[] = [];
	private readonly _version = signal(0);

	get canUndo(): boolean {
		this._version();
		return this._undo.length > 0;
	}

	get canRedo(): boolean {
		this._version();
		return this._redo.length > 0;
	}

	push(project: VroomProject): void {
		this._undo.push(JSON.stringify(project));
		if (this._undo.length > HISTORY_LIMIT) this._undo.shift();
		this._dropped = this._redo;
		this._redo = [];
		this._version.update((v) => v + 1);
	}

	/** Takes the last push() back (a rejected change): it is no step of the history, and redo works as before. */
	drop(): void {
		this._undo.pop();
		this._redo = this._dropped;
		this._dropped = [];
		this._version.update((v) => v + 1);
	}

	undo(current: VroomProject): VroomProject | null {
		const prev = this._undo.pop();
		if (!prev) return null;
		this._redo.push(JSON.stringify(current));
		this._version.update((v) => v + 1);
		return JSON.parse(prev) as VroomProject;
	}

	redo(current: VroomProject): VroomProject | null {
		const next = this._redo.pop();
		if (!next) return null;
		this._undo.push(JSON.stringify(current));
		this._version.update((v) => v + 1);
		return JSON.parse(next) as VroomProject;
	}

	clear(): void {
		this._undo = [];
		this._redo = [];
		this._dropped = [];
		this._version.update((v) => v + 1);
	}
}
