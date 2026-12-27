/**
 * What the plan says to the utility networks: the rooms (found on a small grid between the walls), the places
 * along the walls where a fitting can stand, the doors and windows and which rooms they join. Ported from
 * ApartmentWallBuilder.Rooms.cs (ComputeRooms) and ApartmentWallBuilder.AutoInfra.cs (PrepareInfra and the
 * Inf* helpers). Pure: plan space only (x, z on the ground), no Three.js.
 */
import { Vec2, Vec3, contourPoints, distance, distanceToSegment, innerEnds } from './vroom-geometry';
import { VROOM_WALL_THICKNESS, VroomInfraItem, VroomProject } from './vroom.interface';
import { opsOf, wallCount, wallLine } from './vroom-walls';

export type RoomKind = 'room' | 'hall' | 'kitchen' | 'bath' | 'balcony';

export function kindOfRoom(name: string): RoomKind {
	const n = (name ?? '').toLowerCase();
	if (n.includes('кухн')) return 'kitchen';
	if (['ван', 'санвуз', 'туалет', 'душ', 'wc', 'убор'].some((w) => n.includes(w))) return 'bath';
	if (['балкон', 'лоджі', 'терас'].some((w) => n.includes(w))) return 'balcony';
	if (['коридор', 'перед', 'хол', 'прихож', 'тамбур'].some((w) => n.includes(w))) return 'hall';
	return 'room';
}

export function isBedroom(name: string): boolean {
	const n = (name ?? '').toLowerCase();
	return n.includes('спальн') || n.includes('дитяч') || n.includes('кабінет');
}

export interface InfraRoom {
	name: string;
	area: number;
	/** a point inside the room, near its middle */
	point: Vec2;
	kind: RoomKind;
}

/** A place along a wall inside a room: where it is, the direction out of the wall, and whether it is a corner. */
export interface InfraSpot {
	p: Vec2;
	n: Vec2;
	corner: boolean;
}

export interface InfraDoor {
	a: Vec2;
	b: Vec2;
	mid: Vec2;
	dir: Vec2;
	n: Vec2;
	window: boolean;
	exterior: boolean;
	/** the hinge is at the b end of the opening */
	hingeB: boolean;
	width: number;
	sill: number;
	height: number;
	ra: number;
	rb: number;
}

export interface InfraFace {
	a: Vec2;
	b: Vec2;
	half: number;
}

export interface InfraPlan {
	lo: Vec2;
	cell: number;
	nx: number;
	ny: number;
	/** -2 outside, -1 wall, >= 0 the fill number of a free cell */
	state: Int32Array;
	fillRoom: number[];
	rooms: InfraRoom[];
	spots: InfraSpot[][];
	doors: InfraDoor[];
	adj: { door: number; room: number }[][];
	faces: InfraFace[];
}

const FREE = -2147483648;
const v2 = (x: number, z: number): Vec2 => ({ x, z });
const dist = distance;

function insidePolygon(p: Vec2, poly: Vec2[]): boolean {
	let inside = false;
	for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
		const a = poly[i];
		const b = poly[j];
		if (a.z > p.z !== b.z > p.z && p.x < ((b.x - a.x) * (p.z - a.z)) / (b.z - a.z) + a.x) inside = !inside;
	}
	return inside;
}

// ------------------------------------------------------------------ the rooms and their places

let _memoKey = '';
let _memoPlan: InfraPlan | null = null;

/** The plan of a project for the networks (cached for the last plan asked for), or null without a closed contour. */
export function analyzePlan(project: VroomProject): InfraPlan | null {
	if (!project.closed || project.walls.length < 3) return null;
	const key = JSON.stringify([project.walls, project.inner, project.rooms, project.ox, project.oz, project.h0]);
	if (key === _memoKey) return _memoPlan;
	_memoKey = key;
	_memoPlan = buildPlan(project);
	return _memoPlan;
}

function buildPlan(project: VroomProject): InfraPlan {
	const pts = contourPoints(project);
	const poly = pts.slice(0, -1);
	let loX = Infinity, loZ = Infinity, hiX = -Infinity, hiZ = -Infinity;
	for (const p of poly) {
		loX = Math.min(loX, p.x); loZ = Math.min(loZ, p.z);
		hiX = Math.max(hiX, p.x); hiZ = Math.max(hiZ, p.z);
	}
	const lo = v2(loX, loZ);
	const cell = Math.max(0.1, Math.max(hiX - loX, hiZ - loZ) / 300);
	const nx = Math.ceil((hiX - loX) / cell) + 1;
	const ny = Math.ceil((hiZ - loZ) / cell) + 1;
	const margin = cell * 0.55;
	const state = new Int32Array(nx * ny);
	for (let j = 0; j < ny; j++) {
		for (let i = 0; i < nx; i++) {
			const c = v2(lo.x + (i + 0.5) * cell, lo.z + (j + 0.5) * cell);
			state[j * nx + i] = insidePolygon(c, poly) ? FREE : -2;
		}
	}

	const faces: InfraFace[] = [];
	const block = (a: Vec2, b: Vec2, half: number) => {
		const r = half + margin;
		const i0 = Math.max(0, Math.floor((Math.min(a.x, b.x) - r - lo.x) / cell));
		const i1 = Math.min(nx - 1, Math.ceil((Math.max(a.x, b.x) + r - lo.x) / cell));
		const j0 = Math.max(0, Math.floor((Math.min(a.z, b.z) - r - lo.z) / cell));
		const j1 = Math.min(ny - 1, Math.ceil((Math.max(a.z, b.z) + r - lo.z) / cell));
		for (let j = j0; j <= j1; j++) {
			for (let i = i0; i <= i1; i++) {
				if (state[j * nx + i] === -2) continue;
				const c = v2(lo.x + (i + 0.5) * cell, lo.z + (j + 0.5) * cell);
				if (distanceToSegment(c, a, b) < r) state[j * nx + i] = -1;
			}
		}
	};

	for (let i = 0; i + 1 < pts.length; i++) {
		block(pts[i], pts[i + 1], VROOM_WALL_THICKNESS * 0.5);
		faces.push({ a: pts[i], b: pts[i + 1], half: VROOM_WALL_THICKNESS * 0.5 });
	}
	for (const w of project.inner) {
		if ((w.x2 - w.x1) ** 2 + (w.z2 - w.z1) ** 2 < 1e-6) continue;
		const [a, b] = innerEnds(project, pts, w);
		const half = Math.max(w.thickness, 0.05) * 0.5;
		block(a, b, half);
		faces.push({ a, b, half });
	}

	// flood fill: every connected free area is a room
	const fills: { cells: number; edges: number; sx: number; sy: number; members: number[] }[] = [];
	const stack: number[] = [];
	for (let start = 0; start < state.length; start++) {
		if (state[start] !== FREE) continue;
		const fill = fills.length;
		const info = { cells: 0, edges: 0, sx: 0, sy: 0, members: [] as number[] };
		state[start] = fill;
		stack.push(start);
		while (stack.length) {
			const cur = stack.pop()!;
			info.members.push(cur);
			const ci = cur % nx;
			const cj = Math.floor(cur / nx);
			info.sx += ci;
			info.sy += cj;
			for (let d = 0; d < 4; d++) {
				const ni = ci + (d === 0 ? 1 : d === 1 ? -1 : 0);
				const nj = cj + (d === 2 ? 1 : d === 3 ? -1 : 0);
				if (ni < 0 || nj < 0 || ni >= nx || nj >= ny) {
					info.edges++;
					continue;
				}
				const s = state[nj * nx + ni];
				if (s === FREE) {
					state[nj * nx + ni] = fill;
					stack.push(nj * nx + ni);
				} else if (s !== fill) info.edges++;
			}
		}
		info.cells = info.members.length;
		fills.push(info);
	}

	const rooms: InfraRoom[] = [];
	const fillRoom: number[] = [];
	fills.forEach((f) => {
		const area = f.cells * cell * cell + f.edges * cell * margin;
		if (area < 0.7) {
			fillRoom.push(-1);
			return;
		}
		const cx = f.sx / f.cells;
		const cy = f.sy / f.cells;
		let best = f.members[0];
		let bestD = Infinity;
		for (const m of f.members) {
			const dx = (m % nx) - cx;
			const dy = Math.floor(m / nx) - cy;
			const dd = dx * dx + dy * dy;
			if (dd < bestD) {
				bestD = dd;
				best = m;
			}
		}
		fillRoom.push(rooms.length);
		rooms.push({
			name: '',
			area,
			point: v2(lo.x + ((best % nx) + 0.5) * cell, lo.z + (Math.floor(best / nx) + 0.5) * cell),
			kind: 'room',
		});
	});

	// names: a name belongs to the room that holds its point (the first name wins)
	for (const label of project.rooms) {
		const i = Math.floor((label.x - lo.x) / cell);
		const j = Math.floor((label.z - lo.z) / cell);
		if (i < 0 || j < 0 || i >= nx || j >= ny) continue;
		const s = state[j * nx + i];
		if (s < 0) continue;
		const r = fillRoom[s];
		if (r === undefined || r < 0) continue;
		if (!rooms[r].name) rooms[r].name = label.name;
	}
	for (const room of rooms) room.kind = kindOfRoom(room.name);

	// the places along the walls of every room
	const spots: InfraSpot[][] = rooms.map(() => []);
	for (let j = 0; j < ny; j++) {
		for (let i = 0; i < nx; i++) {
			const s = state[j * nx + i];
			if (s < 0) continue;
			const r = fillRoom[s];
			if (r === undefined || r < 0) continue;
			let nxv = 0;
			let nzv = 0;
			for (let d = 0; d < 4; d++) {
				const ni = i + (d === 0 ? 1 : d === 1 ? -1 : 0);
				const nj = j + (d === 2 ? 1 : d === 3 ? -1 : 0);
				const wall = ni < 0 || nj < 0 || ni >= nx || nj >= ny || state[nj * nx + ni] < 0;
				if (wall) {
					nxv -= ni - i;
					nzv -= nj - j;
				}
			}
			if (nxv === 0 && nzv === 0) continue;
			const len = Math.hypot(nxv, nzv);
			spots[r].push({
				p: v2(lo.x + (i + 0.5) * cell, lo.z + (j + 0.5) * cell),
				n: v2(nxv / len, nzv / len),
				corner: nxv * nxv + nzv * nzv > 1.5,
			});
		}
	}

	const plan: InfraPlan = { lo, cell, nx, ny, state, fillRoom, rooms, spots, doors: [], adj: rooms.map(() => []), faces };

	// doors and windows, with the rooms on both sides
	if (rooms.length) {
		for (const kind of [1, 2] as const) {
			for (let w = 0; w < wallCount(project, kind); w++) {
				const [a, b] = wallLine(project, kind, w);
				const len = dist(a, b);
				if (len < 1e-3) continue;
				const dir = v2((b.x - a.x) / len, (b.z - a.z) / len);
				const normal = v2(-dir.z, dir.x);
				for (const op of opsOf(project, kind, w)) {
					const d: InfraDoor = {
						a: v2(a.x + dir.x * (op.pos - op.width * 0.5), a.z + dir.z * (op.pos - op.width * 0.5)),
						b: v2(a.x + dir.x * (op.pos + op.width * 0.5), a.z + dir.z * (op.pos + op.width * 0.5)),
						mid: v2(0, 0),
						dir,
						n: normal,
						window: op.window,
						exterior: kind === 1,
						hingeB: op.hingeEnd,
						width: op.width,
						sill: op.window ? op.sill : 0,
						height: op.window ? op.height : Math.max(op.height, 2.0),
						ra: -1,
						rb: -1,
					};
					d.mid = v2((d.a.x + d.b.x) / 2, (d.a.z + d.b.z) / 2);
					d.ra = roomNearWall(plan, d.mid, normal);
					d.rb = roomNearWall(plan, d.mid, v2(-normal.x, -normal.z));
					if (d.rb === d.ra) d.rb = -1;
					plan.doors.push(d);
				}
			}
		}
		plan.doors.forEach((d, di) => {
			if (d.window || d.ra < 0 || d.rb < 0) return;
			plan.adj[d.ra].push({ door: di, room: d.rb });
			plan.adj[d.rb].push({ door: di, room: d.ra });
		});
	}

	return plan;
}

// ------------------------------------------------------------------ questions about the plan

export function roomAt(plan: InfraPlan, p: Vec2): number {
	const i = Math.floor((p.x - plan.lo.x) / plan.cell);
	const j = Math.floor((p.z - plan.lo.z) / plan.cell);
	if (i < 0 || j < 0 || i >= plan.nx || j >= plan.ny) return -1;
	const s = plan.state[j * plan.nx + i];
	return s >= 0 && s < plan.fillRoom.length ? plan.fillRoom[s] : -1;
}

/** The room on one side of a wall at this point (the probe goes a little deeper until it leaves the wall). */
export function roomNearWall(plan: InfraPlan, p: Vec2, n: Vec2): number {
	for (const d of [0.4, 0.5, 0.6, 0.3]) {
		const r = roomAt(plan, v2(p.x + n.x * d, p.z + n.z * d));
		if (r >= 0) return r;
	}
	return -1;
}

export function roomName(plan: InfraPlan, room: number): string {
	return room >= 0 && room < plan.rooms.length ? roomLabel(plan, room) : 'поза приміщеннями';
}

/** The name of a room, or "Кімната N" when it has none. */
export function roomLabel(plan: InfraPlan, room: number): string {
	const name = plan.rooms[room]?.name ?? '';
	return name.length > 0 ? name : `Кімната ${room + 1}`;
}

export function dDoor(plan: InfraPlan, p: Vec2): number {
	let m = 99;
	for (const d of plan.doors) if (!d.window) m = Math.min(m, distanceToSegment(p, d.a, d.b));
	return m;
}

export function dWin(plan: InfraPlan, p: Vec2): number {
	let m = 99;
	for (const d of plan.doors) if (d.window) m = Math.min(m, distanceToSegment(p, d.a, d.b));
	return m;
}

/**
 * The place a door leaf sweeps when it opens: a circle round the hinge as wide as the door. A socket or a switch
 * there is hidden behind the open leaf, so such places are not used.
 */
export function leafZone(plan: InfraPlan, p: Vec2): boolean {
	for (const d of plan.doors) {
		if (d.window) continue;
		const hinge = d.hingeB ? d.b : d.a;
		if (dist(p, hinge) < dist(d.a, d.b) + 0.15) return true;
	}
	return false;
}

export function isFree(plan: InfraPlan, p: Vec2, door: number, win: number): boolean {
	return dDoor(plan, p) >= door && dWin(plan, p) >= win && !leafZone(plan, p);
}

/** The doors to walk through from one room to another (breadth first), or null when they are not joined. */
export function chain(plan: InfraPlan, from: number, to: number): { door: number; room: number }[] | null {
	const nr = plan.rooms.length;
	if (from < 0 || to < 0 || from >= nr || to >= nr) return null;
	if (from === to) return [];
	const prevRoom: number[] = new Array(nr).fill(-2);
	const prevDoor: number[] = new Array(nr).fill(-1);
	const queue = [from];
	prevRoom[from] = -1;
	for (let q = 0; q < queue.length; q++) {
		const c = queue[q];
		if (c === to) break;
		for (const e of plan.adj[c]) {
			if (prevRoom[e.room] !== -2) continue;
			prevRoom[e.room] = c;
			prevDoor[e.room] = e.door;
			queue.push(e.room);
		}
	}
	if (prevRoom[to] === -2) return null;
	const res: { door: number; room: number }[] = [];
	for (let c = to; c !== from; c = prevRoom[c]) res.push({ door: prevDoor[c], room: c });
	return res.reverse();
}

export const V3 = (p: Vec2, h: number): Vec3 => ({ x: p.x, y: h, z: p.z });

/** A line along the plan from one point to another, through the doors of the chain (parallel to the wall, then across it). */
export function poly(plan: InfraPlan, start: Vec2, steps: { door: number; room: number }[] | null, end: Vec2, h: number): Vec3[] {
	const pts: Vec3[] = [V3(start, h)];
	let cur = start;
	for (const step of steps ?? []) {
		const d = plan.doors[step.door];
		const alongX = Math.abs(d.dir.x) >= Math.abs(d.dir.z);
		const elbow = alongX ? v2(d.mid.x, cur.z) : v2(cur.x, d.mid.z);
		pts.push(V3(elbow, h), V3(d.mid, h));
		const probe = v2(d.mid.x + d.n.x * 0.45, d.mid.z + d.n.z * 0.45);
		const side = roomAt(plan, probe) === step.room ? d.n : v2(-d.n.x, -d.n.z);
		cur = v2(d.mid.x + side.x * 0.45, d.mid.z + side.z * 0.45);
		pts.push(V3(cur, h));
	}
	pts.push(V3(v2(end.x, cur.z), h), V3(end, h));
	return pts;
}

/** The corner of the two possible ones that lies nearer to the walls of the room, so pipes run along the walls. */
export function elbow(plan: InfraPlan, room: number, a: Vec2, b: Vec2): Vec2 {
	const e1 = v2(b.x, a.z);
	const e2 = v2(a.x, b.z);
	if (room < 0 || room >= plan.spots.length) return e1;
	let d1 = 99;
	let d2 = 99;
	for (const s of plan.spots[room]) {
		d1 = Math.min(d1, dist(s.p, e1));
		d2 = Math.min(d2, dist(s.p, e2));
	}
	return d1 <= d2 ? e1 : e2;
}

export function itemPoint(it: VroomInfraItem): Vec2 {
	return v2(it.x, it.z);
}

export function itemNormal(it: VroomInfraItem): Vec2 {
	return v2(it.nx, it.nz);
}

export function roomOfItem(plan: InfraPlan, it: VroomInfraItem): number {
	const p = itemPoint(it);
	let r = roomAt(plan, p);
	if (r >= 0) return r;
	for (const d of [0.2, 0.3, 0.4]) {
		r = roomAt(plan, v2(p.x + it.nx * d, p.z + it.nz * d));
		if (r >= 0) return r;
	}
	return -1;
}

function closestOnSegment(p: Vec2, a: Vec2, b: Vec2): Vec2 {
	const abx = b.x - a.x;
	const abz = b.z - a.z;
	const len2 = abx * abx + abz * abz;
	const t = len2 < 1e-12 ? 0 : Math.min(1, Math.max(0, ((p.x - a.x) * abx + (p.z - a.z) * abz) / len2));
	return v2(a.x + abx * t, a.z + abz * t);
}

/**
 * The real surface of the wall nearest to a point, and the direction out of it into the room. The grid spots lie up
 * to a cell from the wall, so a fitting placed on them would hang in the air: this puts it on the wall itself.
 */
export function wallFace(plan: InfraPlan, p: Vec2): { face: Vec2; normal: Vec2 } | null {
	let best = Infinity;
	let bestFace = p;
	let bestNormal = v2(0, 0);
	for (const f of plan.faces) {
		if ((f.b.x - f.a.x) ** 2 + (f.b.z - f.a.z) ** 2 < 1e-6) continue;
		const c = closestOnSegment(p, f.a, f.b);
		const gap = dist(p, c) - f.half;
		if (gap >= best) continue;
		const dx = p.x - c.x;
		const dz = p.z - c.z;
		const len = Math.hypot(dx, dz);
		if (len < 1e-4) continue;
		best = gap;
		bestNormal = v2(dx / len, dz / len);
		bestFace = v2(c.x + bestNormal.x * f.half, c.z + bestNormal.z * f.half);
	}
	return best < 0.5 ? { face: bestFace, normal: bestNormal } : null;
}

/** The kinds that are fixed to a wall (their drawing sits on the wall surface). */
const ON_WALL = new Set([
	'socket', 'switch', 'lvpoint', 'panel', 'board', 'radiator', 'towel', 'vent', 'valve',
	'wriser', 'hriser', 'gasriser', 'cooker', 'toilet', 'basin', 'bath', 'washer', 'sink', 'dishwasher',
]);

export function isWallMounted(kind: string): boolean {
	return ON_WALL.has(kind);
}

/** Where a piece really stands: wall fittings are moved onto the wall surface and turned into the room. */
export function itemPose(plan: InfraPlan | null, it: VroomInfraItem): { p: Vec2; n: Vec2 } {
	let p = itemPoint(it);
	let n = itemNormal(it);
	if (plan && ON_WALL.has(it.kind)) {
		const f = wallFace(plan, p);
		if (f) {
			p = f.face;
			n = f.normal;
		}
	}
	return { p, n };
}

// ------------------------------------------------------------------ the fingerprint of a plan

const fx = (v: number): string => String(Math.round(v * 1000));

/** What the networks were laid out for: walls, openings and the names and sizes of the rooms, nothing else. */
export function planSignature(project: VroomProject, plan: InfraPlan | null = analyzePlan(project)): string {
	const ops = (list: { pos: number; width: number; sill: number; height: number; window: boolean; hingeEnd: boolean }[] | undefined) =>
		(list ?? []).map((o) => `${fx(o.pos)},${fx(o.width)},${fx(o.sill)},${fx(o.height)}${o.window ? 'w' : 'd'}${o.hingeEnd ? 'h' : '-'};`).join('');
	let sig = '';
	for (const w of project.walls) sig += `${fx(w.width)},${fx(w.height)},${fx(w.angle)}[${ops(w.openings)}]`;
	sig += '|';
	for (const w of project.inner) sig += `${fx(w.x1)},${fx(w.z1)},${fx(w.x2)},${fx(w.z2)},${fx(w.thickness)}[${ops(w.openings)}]`;
	sig += '|';
	for (const r of plan?.rooms ?? []) sig += `${r.name}@${fx(r.area)};`;
	return sig;
}

export function planHasDoorAndWindow(project: VroomProject): boolean {
	let door = false;
	let window = false;
	for (const list of [...project.walls, ...project.inner]) {
		for (const o of list.openings ?? []) {
			if (o.window) window = true;
			else door = true;
		}
	}
	return door && window;
}

/** The ready layout was drawn for the 3A plan: the contour must have its bounds (the Unity PlanMatchesNetworks). */
export function planMatches3A(project: VroomProject): boolean {
	if (!project.closed || project.walls.length < 3) return false;
	const pts = contourPoints(project);
	let minX = Infinity, minZ = Infinity, maxX = -Infinity, maxZ = -Infinity;
	for (const p of pts) {
		minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x);
		minZ = Math.min(minZ, p.z); maxZ = Math.max(maxZ, p.z);
	}
	return Math.abs(minX + 0.91) < 0.4 && Math.abs(maxX - 12.91) < 0.4 && Math.abs(minZ) < 0.4 && Math.abs(maxZ - 8.1) < 0.4;
}
