/**
 * The surfaces of the finishes as plain vertex arrays (no Three.js): the floor and ceiling of every room, the
 * wall faces of every room with the doors and windows cut out, the thresholds between different floors, and the
 * highlight of a selection. Ported from VRoom (ApartmentWallBuilder.Finish.cs BuildFinishes); where Unity laid a
 * strip for every grid cell next to a wall, a wall face is cut into runs of one wall side that belong to one room.
 *
 * Positions come out in Three.js space (x, y, -z) with a winding that matches the stated normal.
 */
import { DEFAULT_CEILING_ID, FinishItem, FinishSurface, findFinish } from './vroom-finish-catalog';
import { FINISH_NONE, FinishDoor, finishGet, finishItemFor, finishTurnOf, findDoors, roomEntryDir } from './vroom-finish';
import { Vec2, contourPoints, endReach, innerEnds } from './vroom-geometry';
import { VroomRooms } from './vroom-rooms';
import { VROOM_WALL_THICKNESS, VroomOpening, VroomProject } from './vroom.interface';

export interface SurfaceBucket {
	item: FinishItem;
	positions: number[];
	uvs: number[];
}

/** A stretch of one side of a wall that borders one room. */
export interface WallRun {
	room: number;
	kind: 1 | 2;
	index: number;
	/** the wall line starts at o and runs along dir; n points from the wall into the room */
	o: Vec2;
	dir: Vec2;
	n: Vec2;
	half: number;
	/** from and to, metres along the wall from o */
	t0: number;
	t1: number;
	height: number;
	ops: VroomOpening[];
	/** the covering of this run (null = bare) */
	item: FinishItem | null;
}

export interface FinishSurfaces {
	floors: SurfaceBucket[];
	ceilings: SurfaceBucket[];
	walls: SurfaceBucket[];
	/** thresholds between rooms with different floors, as triangles (Three.js space) */
	thresholds: number[];
	runs: WallRun[];
	/** the ceiling height of the floor */
	top: number;
}

/** What is selected in the finish editor, for the highlight. */
export interface FinishSelection {
	surface: FinishSurface;
	roomPoint: Vec2 | null;
	wall: { x: number; z: number; nx: number; nz: number } | null;
	/** walls: every wall of the room, not only the clicked one */
	wholeRoom: boolean;
}

type P3 = [number, number, number];

class Buckets {
	private readonly _map = new Map<string, SurfaceBucket>();

	bucket(item: FinishItem): SurfaceBucket {
		let b = this._map.get(item.id);
		if (!b) {
			b = { item, positions: [], uvs: [] };
			this._map.set(item.id, b);
		}
		return b;
	}

	get list(): SurfaceBucket[] {
		return [...this._map.values()].filter((b) => b.positions.length);
	}
}

/** Pushes a quad (plan-space corners) as two triangles in Three.js space that face `normal` (Three.js space). */
function pushQuad(out: number[], uvOut: number[] | null, plan: [P3, P3, P3, P3], uv: [number, number][] | null, normal: P3): void {
	const t = plan.map(([x, y, z]) => [x, y, -z] as P3);
	for (const [i, j, k] of [
		[0, 1, 2],
		[0, 2, 3],
	]) {
		const a = t[i];
		const b = t[j];
		const c = t[k];
		const abx = b[0] - a[0];
		const aby = b[1] - a[1];
		const abz = b[2] - a[2];
		const acx = c[0] - a[0];
		const acy = c[1] - a[1];
		const acz = c[2] - a[2];
		const cx = aby * acz - abz * acy;
		const cy = abz * acx - abx * acz;
		const cz = abx * acy - aby * acx;
		const flip = cx * normal[0] + cy * normal[1] + cz * normal[2] < 0;
		const order = flip ? [i, k, j] : [i, j, k];
		for (const m of order) {
			out.push(t[m][0], t[m][1], t[m][2]);
			if (uvOut && uv) uvOut.push(uv[m][0], uv[m][1]);
		}
	}
}

function finishUv(p: Vec2, dir: Vec2, turn: number, scale: number): [number, number] {
	const d = turn === 2 ? { x: -dir.z, z: dir.x } : dir;
	const perp = { x: -d.z, z: d.x };
	return [(p.x * d.x + p.z * d.z) / scale, (p.x * perp.x + p.z * perp.z) / scale];
}

const unit = (x: number, z: number): Vec2 => {
	const len = Math.hypot(x, z);
	return len < 1e-9 ? { x: 0, z: 0 } : { x: x / len, z: z / len };
};

const PROBE = 0.12;

/** The runs of wall faces next to rooms (without coverings resolved). */
function findRuns(project: VroomProject, rooms: VroomRooms): WallRun[] {
	const runs: WallRun[] = [];
	const pts = contourPoints(project);
	const step0 = Math.max(0.03, rooms.cell);

	const cut = (
		kind: 1 | 2,
		index: number,
		o: Vec2,
		dir: Vec2,
		t0: number,
		t1: number,
		half: number,
		height: number,
		ops: VroomOpening[],
	): void => {
		if (t1 - t0 < 0.05) return;
		const count = Math.max(1, Math.ceil((t1 - t0) / step0));
		const step = (t1 - t0) / count;
		for (const side of [1, -1]) {
			const n = { x: -dir.z * side, z: dir.x * side };
			const samples: number[] = [];
			for (let k = 0; k < count; k++) {
				const t = t0 + (k + 0.5) * step;
				const d = half + PROBE;
				samples.push(rooms.roomAt({ x: o.x + dir.x * t + n.x * d, z: o.z + dir.z * t + n.z * d }));
			}
			// a gap inside a stretch of one room (a corner of a neighbour, a pillar) is closed
			for (let k = 0; k < count; k++) {
				if (samples[k] >= 0) continue;
				let l = k - 1;
				while (l >= 0 && samples[l] < 0) l--;
				let r = k;
				while (r < count && samples[r] < 0) r++;
				if (l >= 0 && r < count && samples[l] === samples[r] && r - l <= 12) for (let m = l + 1; m < r; m++) samples[m] = samples[l];
				k = r;
			}
			let k = 0;
			while (k < count) {
				if (samples[k] < 0) {
					k++;
					continue;
				}
				let e = k;
				while (e + 1 < count && samples[e + 1] === samples[k]) e++;
				runs.push({
					room: samples[k],
					kind,
					index,
					o,
					dir,
					n,
					half,
					t0: t0 + k * step,
					t1: t0 + (e + 1) * step,
					height,
					ops,
					item: null,
				});
				k = e + 1;
			}
		}
	};

	project.walls.forEach((wall, i) => {
		if (i + 1 >= pts.length) return;
		const dir = unit(pts[i + 1].x - pts[i].x, pts[i + 1].z - pts[i].z);
		if (dir.x === 0 && dir.z === 0) return;
		const len = Math.hypot(pts[i + 1].x - pts[i].x, pts[i + 1].z - pts[i].z);
		const half = VROOM_WALL_THICKNESS * 0.5;
		cut(1, i, pts[i], dir, -half, len + half, half, wall.height, wall.openings ?? []);
	});

	project.inner.forEach((w, i) => {
		const o = { x: w.x1, z: w.z1 };
		const dir = unit(w.x2 - w.x1, w.z2 - w.z1);
		if (dir.x === 0 && dir.z === 0) return;
		const [a, b] = innerEnds(project, pts, w);
		const t0 = (a.x - o.x) * dir.x + (a.z - o.z) * dir.z - endReach(project, pts, a, i);
		const t1 = (b.x - o.x) * dir.x + (b.z - o.z) * dir.z + endReach(project, pts, b, i);
		cut(2, i, o, dir, t0, t1, w.thickness * 0.5, w.height, w.openings ?? []);
	});

	return runs;
}

/** The run a wall record (a point on the surface and the direction into the room) belongs to, or -1. */
export function findWallRun(runs: WallRun[], rooms: VroomRooms, p: Vec2, n: Vec2): number {
	const room = rooms.roomAt({ x: p.x + n.x * 0.3, z: p.z + n.z * 0.3 });
	if (room < 0) return -1;
	let best = -1;
	let bestD = Infinity;
	runs.forEach((run, i) => {
		if (run.room !== room || run.n.x * n.x + run.n.z * n.z < 0.9) return;
		const rx = p.x - run.o.x;
		const rz = p.z - run.o.z;
		if (Math.abs(rx * run.n.x + rz * run.n.z - run.half) > 0.12) return;
		const t = rx * run.dir.x + rz * run.dir.z;
		const d = t < run.t0 ? run.t0 - t : t > run.t1 ? t - run.t1 : 0;
		if (d < 0.3 && d < bestD) {
			bestD = d;
			best = i;
		}
	});
	return best;
}

function resolveRunItems(project: VroomProject, rooms: VroomRooms, runs: WallRun[]): void {
	const byRoom = new Map<number, FinishItem | null>();
	for (const run of runs) {
		if (!byRoom.has(run.room)) byRoom.set(run.room, finishItemFor(project, rooms, run.room, 'wall'));
		run.item = byRoom.get(run.room) ?? null;
	}
	for (const w of project.finWalls) {
		const index = findWallRun(runs, rooms, { x: w.x, z: w.z }, { x: w.nx, z: w.nz });
		if (index >= 0) runs[index].item = w.id === FINISH_NONE ? null : findFinish(w.id);
	}
}

/** Wall faces with the openings left out, for one run. */
function wallQuads(run: WallRun, scale: number, lift: number, out: number[], uvOut: number[] | null, openings = true): void {
	const top = run.height - 0.01;
	const tangent = { x: -run.n.z, z: run.n.x };
	const off = run.half + lift;
	const at = (t: number, y: number): P3 => [run.o.x + run.dir.x * t + run.n.x * off, y, run.o.z + run.dir.z * t + run.n.z * off];
	const uvAt = (t: number, y: number): [number, number] => {
		const p = at(t, y);
		return [(p[0] * tangent.x + p[2] * tangent.z) / scale, y / scale];
	};
	const normal: P3 = [run.n.x, 0, -run.n.z];
	const piece = (ta: number, tb: number, ya: number, yb: number): void => {
		if (tb - ta < 0.01 || yb - ya < 0.01) return;
		pushQuad(out, uvOut, [at(ta, ya), at(tb, ya), at(tb, yb), at(ta, yb)], [uvAt(ta, ya), uvAt(tb, ya), uvAt(tb, yb), uvAt(ta, yb)], normal);
	};

	const ops = openings
		? [...run.ops]
				.map((op) => ({
					lo: Math.max(op.pos - op.width / 2, run.t0),
					hi: Math.min(op.pos + op.width / 2, run.t1),
					y0: op.window ? op.sill : 0,
					y1: op.window ? op.sill + op.height : Math.max(op.sill + op.height, 2),
				}))
				.filter((o) => o.hi - o.lo > 0.01)
				.sort((a, b) => a.lo - b.lo)
		: [];
	let cursor = run.t0;
	for (const o of ops) {
		if (o.lo < cursor) continue;
		piece(cursor, o.lo, 0, top);
		piece(o.lo, o.hi, 0, Math.min(o.y0, top));
		piece(o.lo, o.hi, Math.min(o.y1, top), top);
		cursor = o.hi;
	}
	piece(cursor, run.t1, 0, top);
}

/** The ceiling height of a floor: its tallest exterior wall (the interior ones, then 2.7 m). */
export function finishTop(project: VroomProject): number {
	let top = 0;
	for (const w of project.walls) top = Math.max(top, w.height);
	if (top < 1) for (const w of project.inner) top = Math.max(top, w.height);
	return top < 1 ? 2.7 : top;
}

export interface FinishBuildOptions {
	/** also build the ceilings (they are only drawn when the viewer asks) */
	ceilings: boolean;
}

export function buildFinishSurfaces(project: VroomProject, rooms: VroomRooms, options: FinishBuildOptions): FinishSurfaces {
	const result: FinishSurfaces = { floors: [], ceilings: [], walls: [], thresholds: [], runs: [], top: finishTop(project) };
	if (!rooms.ok || !rooms.rooms.length) return result;
	const top = result.top;
	const nr = rooms.rooms.length;
	const doors = findDoors(project, rooms);

	const floorItems: (FinishItem | null)[] = [];
	const ceilItems: (FinishItem | null)[] = [];
	const dirs: Vec2[] = [];
	const turns: number[] = [];
	for (let r = 0; r < nr; r++) {
		floorItems.push(finishItemFor(project, rooms, r, 'floor'));
		const ceilId = finishGet(project, rooms, r, 'ceiling');
		ceilItems.push(ceilId === FINISH_NONE ? null : (findFinish(ceilId) ?? findFinish(DEFAULT_CEILING_ID)));
		dirs.push(roomEntryDir(doors, r));
		turns.push(finishTurnOf(project, rooms, r));
	}

	// floor and ceiling: the free cells of the room grid, in runs along a row
	const floors = new Buckets();
	const ceilings = new Buckets();
	const e = rooms.cell * 0.6; // a little over the edge, so no gap is left against the walls
	for (let j = 0; j < rooms.ny; j++) {
		let i = 0;
		while (i < rooms.nx) {
			const room = rooms.cellRoom(i, j);
			if (room < 0) {
				i++;
				continue;
			}
			let i1 = i;
			while (i1 + 1 < rooms.nx && rooms.cellRoom(i1 + 1, j) === room) i1++;
			const x0 = rooms.lo.x + i * rooms.cell - e;
			const x1 = rooms.lo.x + (i1 + 1) * rooms.cell + e;
			const z0 = rooms.lo.z + j * rooms.cell - e;
			const z1 = rooms.lo.z + (j + 1) * rooms.cell + e;
			const corners = [
				{ x: x0, z: z0 },
				{ x: x0, z: z1 },
				{ x: x1, z: z1 },
				{ x: x1, z: z0 },
			];
			const fi = floorItems[room];
			if (fi) {
				const b = floors.bucket(fi);
				pushQuad(
					b.positions,
					b.uvs,
					corners.map((c) => [c.x, 0.018, c.z] as P3) as [P3, P3, P3, P3],
					corners.map((c) => finishUv(c, dirs[room], turns[room], fi.scale)),
					[0, 1, 0],
				);
			}
			const ci = options.ceilings ? ceilItems[room] : null;
			if (ci) {
				const b = ceilings.bucket(ci);
				pushQuad(
					b.positions,
					b.uvs,
					corners.map((c) => [c.x, top - 0.018, c.z] as P3) as [P3, P3, P3, P3],
					corners.map((c) => finishUv(c, dirs[room], turns[room], ci.scale)),
					[0, -1, 0],
				);
			}
			i = i1 + 1;
		}
	}
	result.floors = floors.list;
	result.ceilings = ceilings.list;

	// thresholds: where the floors of two rooms differ, a strip across the doorway hides the joint
	for (const d of doors) {
		if (d.window || d.ra < 0 || d.rb < 0 || d.ra === d.rb) continue;
		if ((floorItems[d.ra]?.id ?? '') === (floorItems[d.rb]?.id ?? '')) continue;
		addThreshold(result.thresholds, d);
	}

	// walls
	const runs = findRuns(project, rooms);
	resolveRunItems(project, rooms, runs);
	const walls = new Buckets();
	for (const run of runs) {
		if (!run.item) continue;
		const b = walls.bucket(run.item);
		wallQuads(run, run.item.scale, 0.004, b.positions, b.uvs);
	}
	result.walls = walls.list;
	result.runs = runs;
	return result;
}

function addThreshold(out: number[], d: FinishDoor): void {
	const w = Math.max(0.5, d.width) / 2;
	const depth = 0.06;
	const c = (a: number, b: number): Vec2 => ({
		x: d.mid.x + d.dir.x * w * a + d.n.x * depth * b,
		z: d.mid.z + d.dir.z * w * a + d.n.z * depth * b,
	});
	const ring = [c(-1, -1), c(1, -1), c(1, 1), c(-1, 1)];
	const h = 0.03;
	pushQuad(out, null, ring.map((p) => [p.x, h, p.z] as P3) as [P3, P3, P3, P3], null, [0, 1, 0]);
	for (let k = 0; k < 4; k++) {
		const p = ring[k];
		const q = ring[(k + 1) % 4];
		const nx = q.z - p.z;
		const nz = -(q.x - p.x);
		pushQuad(out, null, [[p.x, 0, p.z], [q.x, 0, q.z], [q.x, h, q.z], [p.x, h, p.z]], null, [nx, 0, -nz]);
	}
}

/**
 * The highlight of the selection as triangles (Three.js space): the cells of the selected room (at the floor, or
 * under the ceiling on the ceiling tab), or the selected wall face (or every face of the room).
 */
export function buildFinishHighlight(project: VroomProject, rooms: VroomRooms, surfaces: FinishSurfaces | null, sel: FinishSelection): number[] {
	const out: number[] = [];
	if (!rooms.ok) return out;
	const room = sel.roomPoint ? rooms.roomAt(sel.roomPoint) : -1;

	if (sel.surface === 'wall') {
		const runs = surfaces?.runs ?? [];
		if (sel.wall && !sel.wholeRoom) {
			const index = findWallRun(runs, rooms, { x: sel.wall.x, z: sel.wall.z }, { x: sel.wall.nx, z: sel.wall.nz });
			if (index >= 0) wallQuads(runs[index], 1, 0.01, out, null, false);
		} else if (room >= 0) {
			for (const run of runs) if (run.room === room) wallQuads(run, 1, 0.01, out, null, false);
		}
		return out;
	}

	if (room < 0) return out;
	const y = sel.surface === 'ceiling' ? finishTop(project) - 0.03 : 0.026;
	const normal: P3 = sel.surface === 'ceiling' ? [0, -1, 0] : [0, 1, 0];
	for (let j = 0; j < rooms.ny; j++) {
		for (let i = 0; i < rooms.nx; i++) {
			if (rooms.cellRoom(i, j) !== room) continue;
			const x0 = rooms.lo.x + i * rooms.cell;
			const z0 = rooms.lo.z + j * rooms.cell;
			const x1 = x0 + rooms.cell;
			const z1 = z0 + rooms.cell;
			pushQuad(out, null, [[x0, y, z0], [x0, y, z1], [x1, y, z1], [x1, y, z0]], null, normal);
		}
	}
	return out;
}
