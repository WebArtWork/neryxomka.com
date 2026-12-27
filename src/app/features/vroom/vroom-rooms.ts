/**
 * Room detection, ported from VRoom (ApartmentWallBuilder.Rooms.cs ComputeRooms): the closed contour and the
 * interior walls cut the apartment into areas. Every area is found on a small grid (a flood fill between the
 * walls), so doorways do not join rooms, only walls do. A room name belongs to a point of the plan, so it
 * follows the room when the walls around it move.
 *
 * Pure: plan space only (x, z on the ground), nothing about Three.js.
 */
import { Vec2, contourPoints, distanceToSegment, innerEnds } from './vroom-geometry';
import { VROOM_WALL_THICKNESS, VroomProject } from './vroom.interface';

export interface DetectedRoom {
	/** where the name is written: the free cell nearest to the middle of the room */
	point: Vec2;
	/** square metres */
	area: number;
	name: string;
	/** indexes in project.rooms of the names that lie in this room */
	labels: number[];
}

/** The rooms of one floor and the grid they were found on. */
export interface VroomRooms {
	rooms: DetectedRoom[];
	/** false when the contour is not closed (no rooms then) */
	ok: boolean;
	lo: Vec2;
	cell: number;
	nx: number;
	ny: number;
	/** per cell: OUTSIDE, WALL or the number of the area filled */
	state: Int32Array;
	/** area number -> index in rooms (-1 = too small to be a room) */
	fillRoom: number[];
	/** the room at a plan point, or -1 */
	roomAt(p: Vec2): number;
	/** the room of a grid cell, or -1 */
	cellRoom(i: number, j: number): number;
	/** the room on one side of a wall at p (n points into the room; the probe goes a little deeper until it leaves the wall) */
	roomNearWall(p: Vec2, n: Vec2): number;
}

const OUTSIDE = -2;
const WALL = -1;
const FREE = -3;

function insidePolygon(p: Vec2, poly: Vec2[]): boolean {
	let inside = false;
	for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
		const a = poly[i];
		const b = poly[j];
		if (a.z > p.z !== b.z > p.z && p.x < ((b.x - a.x) * (p.z - a.z)) / (b.z - a.z) + a.x) inside = !inside;
	}
	return inside;
}

function emptyRooms(): VroomRooms {
	return {
		rooms: [],
		ok: false,
		lo: { x: 0, z: 0 },
		cell: 1,
		nx: 0,
		ny: 0,
		state: new Int32Array(0),
		fillRoom: [],
		roomAt: () => -1,
		cellRoom: () => -1,
		roomNearWall: () => -1,
	};
}

/** Finds the rooms of a floor (empty when the contour is not closed). */
export function detectRooms(project: VroomProject): VroomRooms {
	if (!project.closed || project.walls.length < 3) return emptyRooms();

	const pts = contourPoints(project);
	const poly = pts.slice(0, pts.length - 1);
	let lo = poly[0];
	let hi = poly[0];
	for (const p of poly) {
		lo = { x: Math.min(lo.x, p.x), z: Math.min(lo.z, p.z) };
		hi = { x: Math.max(hi.x, p.x), z: Math.max(hi.z, p.z) };
	}
	const cell = Math.max(0.1, Math.max(hi.x - lo.x, hi.z - lo.z) / 300);
	const nx = Math.ceil((hi.x - lo.x) / cell) + 1;
	const ny = Math.ceil((hi.z - lo.z) / cell) + 1;
	const margin = cell * 0.55;

	// state: OUTSIDE outside the apartment, WALL a wall, FREE not filled yet, >= 0 the area number once filled
	const state = new Int32Array(nx * ny);
	for (let j = 0; j < ny; j++) {
		for (let i = 0; i < nx; i++) {
			const c = { x: lo.x + (i + 0.5) * cell, z: lo.z + (j + 0.5) * cell };
			state[j * nx + i] = insidePolygon(c, poly) ? FREE : OUTSIDE;
		}
	}

	const block = (a: Vec2, b: Vec2, half: number): void => {
		const r = half + margin;
		const i0 = Math.max(0, Math.floor((Math.min(a.x, b.x) - r - lo.x) / cell));
		const i1 = Math.min(nx - 1, Math.ceil((Math.max(a.x, b.x) + r - lo.x) / cell));
		const j0 = Math.max(0, Math.floor((Math.min(a.z, b.z) - r - lo.z) / cell));
		const j1 = Math.min(ny - 1, Math.ceil((Math.max(a.z, b.z) + r - lo.z) / cell));
		for (let j = j0; j <= j1; j++) {
			for (let i = i0; i <= i1; i++) {
				if (state[j * nx + i] === OUTSIDE) continue;
				const c = { x: lo.x + (i + 0.5) * cell, z: lo.z + (j + 0.5) * cell };
				if (distanceToSegment(c, a, b) < r) state[j * nx + i] = WALL;
			}
		}
	};

	for (let i = 0; i + 1 < pts.length; i++) block(pts[i], pts[i + 1], VROOM_WALL_THICKNESS * 0.5);
	for (const w of project.inner) {
		if ((w.x2 - w.x1) ** 2 + (w.z2 - w.z1) ** 2 < 1e-6) continue;
		const [a, b] = innerEnds(project, pts, w);
		block(a, b, Math.max(w.thickness, 0.05) * 0.5);
	}

	// flood fill: every connected free area is a room
	const stack: number[] = [];
	let fill = 0;
	const sumX: number[] = [];
	const sumZ: number[] = [];
	const cells: number[] = [];
	const edges: number[] = [];
	const members: number[][] = [];
	for (let start = 0; start < state.length; start++) {
		if (state[start] !== FREE) continue;
		const list: number[] = [];
		let sx = 0;
		let sz = 0;
		let edgeCount = 0;
		state[start] = fill;
		stack.push(start);
		while (stack.length) {
			const cur = stack.pop()!;
			list.push(cur);
			const ci = cur % nx;
			const cj = Math.floor(cur / nx);
			sx += ci;
			sz += cj;
			for (let d = 0; d < 4; d++) {
				const ni = ci + (d === 0 ? 1 : d === 1 ? -1 : 0);
				const nj = cj + (d === 2 ? 1 : d === 3 ? -1 : 0);
				if (ni < 0 || nj < 0 || ni >= nx || nj >= ny) {
					edgeCount++;
					continue;
				}
				const s = state[nj * nx + ni];
				if (s === FREE) {
					state[nj * nx + ni] = fill;
					stack.push(nj * nx + ni);
				} else if (s !== fill) edgeCount++;
			}
		}
		sumX.push(sx);
		sumZ.push(sz);
		cells.push(list.length);
		edges.push(edgeCount);
		members.push(list);
		fill++;
	}

	const rooms: DetectedRoom[] = [];
	const fillRoom: number[] = new Array(fill).fill(-1);
	for (let f = 0; f < fill; f++) {
		const area = cells[f] * cell * cell + edges[f] * cell * margin;
		if (area < 0.7) continue;
		// the written name goes to the free cell nearest to the middle of the room
		const cx = sumX[f] / cells[f];
		const cz = sumZ[f] / cells[f];
		let best = members[f][0];
		let bestD = Infinity;
		for (const m of members[f]) {
			const dx = (m % nx) - cx;
			const dz = Math.floor(m / nx) - cz;
			const dd = dx * dx + dz * dz;
			if (dd < bestD) {
				bestD = dd;
				best = m;
			}
		}
		fillRoom[f] = rooms.length;
		rooms.push({
			area,
			name: '',
			labels: [],
			point: { x: lo.x + ((best % nx) + 0.5) * cell, z: lo.z + (Math.floor(best / nx) + 0.5) * cell },
		});
	}

	const cellRoom = (i: number, j: number): number => {
		const s = state[j * nx + i];
		return s >= 0 && s < fillRoom.length ? fillRoom[s] : -1;
	};
	const roomAt = (p: Vec2): number => {
		const i = Math.floor((p.x - lo.x) / cell);
		const j = Math.floor((p.z - lo.z) / cell);
		if (i < 0 || j < 0 || i >= nx || j >= ny) return -1;
		return cellRoom(i, j);
	};

	// names: a name belongs to the room that holds its point (the first name wins when two meet in one room)
	project.rooms.forEach((label, k) => {
		const r = roomAt({ x: label.x, z: label.z });
		if (r < 0) return;
		rooms[r].labels.push(k);
		if (!rooms[r].name) rooms[r].name = label.name;
	});

	return {
		rooms,
		ok: true,
		lo,
		cell,
		nx,
		ny,
		state,
		fillRoom,
		roomAt,
		cellRoom,
		roomNearWall: (p, n) => {
			for (const d of [0.4, 0.5, 0.6, 0.3]) {
				const r = roomAt({ x: p.x + n.x * d, z: p.z + n.z * d });
				if (r >= 0) return r;
			}
			return -1;
		},
	};
}

/** The title of a room for lists: its name, or "Кімната N", with the area. */
export function roomTitle(rooms: VroomRooms, index: number): string {
	const room = rooms.rooms[index];
	if (!room) return '';
	const area = `${room.area.toFixed(1)} м²`;
	return room.name ? `${room.name} · ${area}` : `Кімната ${index + 1} · ${area}`;
}

const cache = new WeakMap<VroomProject, { key: string; rooms: VroomRooms }>();

/**
 * detectRooms with a cache per project object (and a check on the fields the rooms depend on, in case the
 * object was changed in place).
 */
export function roomsOf(project: VroomProject): VroomRooms {
	const key = JSON.stringify([project.walls, project.inner, project.closed, project.ox, project.oz, project.h0, project.rooms]);
	const hit = cache.get(project);
	if (hit && hit.key === key) return hit.rooms;
	const rooms = detectRooms(project);
	cache.set(project, { key, rooms });
	return rooms;
}
