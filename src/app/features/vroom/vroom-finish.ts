/**
 * Pure logic of the finishes, ported from VRoom (ApartmentWallBuilder.Finish.cs): which covering a room or a
 * wall gets (the whole apartment, the room's own, a single wall's own), and the edits that set, take off or
 * turn coverings on a floor of the building. Everything works on a VroomProject and returns EditResult-like
 * results; rendering is in vroom-finish-surfaces.ts and vroom-renderer.ts.
 *
 * A covering id is a catalog id; "" = not chosen (follow the apartment); "none" = deliberately left bare.
 */
import { FinishItem, FinishSurface, findFinish } from './vroom-finish-catalog';
import { Vec2, contourPoints } from './vroom-geometry';
import { VroomRooms } from './vroom-rooms';
import { EditResult, cloneProject } from './vroom-walls';
import { VroomProject, VroomRoomFinish, VroomWallFinish } from './vroom.interface';

export const FINISH_NONE = 'none';

/** A door or window with the rooms on both sides (from the openings of the walls). */
export interface FinishDoor {
	mid: Vec2;
	dir: Vec2;
	/** the wall normal: the way in through a door */
	n: Vec2;
	window: boolean;
	/** a door in an exterior wall: the entrance of the apartment */
	exterior: boolean;
	width: number;
	/** the rooms on the two sides, -1 outside */
	ra: number;
	rb: number;
}

const unit = (x: number, z: number): Vec2 => {
	const len = Math.hypot(x, z);
	return len < 1e-9 ? { x: 0, z: 0 } : { x: x / len, z: z / len };
};

/** Every opening of the floor with its rooms (InfraDoor of the Unity app). */
export function findDoors(project: VroomProject, rooms: VroomRooms): FinishDoor[] {
	const doors: FinishDoor[] = [];
	if (!rooms.ok) return doors;
	const pts = contourPoints(project);
	const add = (a: Vec2, b: Vec2, ops: VroomProject['walls'][number]['openings'], exterior: boolean): void => {
		const dir = unit(b.x - a.x, b.z - a.z);
		if (dir.x === 0 && dir.z === 0) return;
		const n = { x: -dir.z, z: dir.x };
		for (const op of ops ?? []) {
			const mid = { x: a.x + dir.x * op.pos, z: a.z + dir.z * op.pos };
			doors.push({
				mid,
				dir,
				n,
				window: op.window,
				exterior,
				width: op.width,
				ra: rooms.roomNearWall(mid, n),
				rb: rooms.roomNearWall(mid, { x: -n.x, z: -n.z }),
			});
		}
	};
	project.walls.forEach((wall, i) => {
		if (i + 1 < pts.length) add(pts[i], pts[i + 1], wall.openings, true);
	});
	for (const w of project.inner) add({ x: w.x1, z: w.z1 }, { x: w.x2, z: w.z2 }, w.openings, false);
	return doors;
}

/** The way in from the entrance door of a room; the floor is laid along it (or across it). */
export function roomEntryDir(doors: FinishDoor[], room: number): Vec2 {
	let best: FinishDoor | null = null;
	for (const d of doors) {
		if (d.window || (d.ra !== room && d.rb !== room)) continue;
		if (!best || (d.exterior && !best.exterior)) best = d;
	}
	return best && (best.n.x !== 0 || best.n.z !== 0) ? best.n : { x: 1, z: 0 };
}

// ------------------------------------------------------------------ what a room gets

/** The room's own record (found by the point it was made at), if any. */
export function roomOverride(project: VroomProject, rooms: VroomRooms, room: number): VroomRoomFinish | null {
	if (room < 0) return null;
	for (const f of project.finRooms) if (rooms.roomAt({ x: f.x, z: f.z }) === room) return f;
	return null;
}

function surfaceOf(f: VroomRoomFinish, surface: FinishSurface): string {
	return surface === 'floor' ? f.floor : surface === 'wall' ? f.wall : f.ceiling;
}

function setSurfaceOf(f: VroomRoomFinish, surface: FinishSurface, id: string): void {
	if (surface === 'floor') f.floor = id;
	else if (surface === 'wall') f.wall = id;
	else f.ceiling = id;
}

function apartmentId(project: VroomProject, surface: FinishSurface): string {
	return surface === 'floor' ? project.finFloor : surface === 'wall' ? project.finWall : project.finCeiling;
}

/** The covering id of a surface of a room: its own, or the one of the whole apartment ("" = none). */
export function finishGet(project: VroomProject, rooms: VroomRooms, room: number, surface: FinishSurface): string {
	const own = roomOverride(project, rooms, room);
	const id = own ? surfaceOf(own, surface) : '';
	return id || apartmentId(project, surface);
}

/** The covering of a surface of a room, or null when it is bare. */
export function finishItemFor(
	project: VroomProject,
	rooms: VroomRooms,
	room: number,
	surface: FinishSurface,
): FinishItem | null {
	const id = finishGet(project, rooms, room, surface);
	return id === FINISH_NONE ? null : findFinish(id);
}

/** How the pattern of the floor and the ceiling of a room runs: 1 along the way in from the entrance door, 2 across. */
export function finishTurnOf(project: VroomProject, rooms: VroomRooms, room: number): number {
	const own = roomOverride(project, rooms, room);
	return own && own.turn !== 0 ? own.turn : project.finTurn || 1;
}

/** True when the floor has any covering set (nothing to draw otherwise). */
export function hasFinishes(project: VroomProject): boolean {
	return !!(
		project.finFloor ||
		project.finWall ||
		project.finCeiling ||
		project.finRooms.length ||
		project.finWalls.length
	);
}

/** A wall's own covering matching a point of its surface and the direction into the room (null = none). */
export function wallFinishAt(project: VroomProject, p: Vec2, n: Vec2): VroomWallFinish | null {
	for (const w of project.finWalls) {
		if (Math.hypot(w.x - p.x, w.z - p.z) < 0.15 && w.nx * n.x + w.nz * n.z > 0.9) return w;
	}
	return null;
}

// ------------------------------------------------------------------ edits

const SURFACE_WORD: Record<FinishSurface, string> = { floor: 'підлогу', wall: 'стіни', ceiling: 'стелю' };

function tidy(p: VroomProject): void {
	p.finRooms = p.finRooms.filter((f) => f.floor || f.wall || f.ceiling || f.turn !== 0);
}

/**
 * Lays a covering on a surface: in the given rooms, or (rooms = null) in the whole apartment. An empty id
 * takes the covering off: for the whole apartment it follows the catalog again, for a room it stays bare.
 */
export function applyFinish(
	project: VroomProject,
	rooms: VroomRooms,
	surface: FinishSurface,
	id: string,
	roomList: number[] | null,
): EditResult {
	if (id && !findFinish(id)) return { error: 'Такого покриття немає в каталозі.' };
	const p = cloneProject(project);

	if (surface === 'wall') {
		if (roomList === null) p.finWalls = [];
		else p.finWalls = p.finWalls.filter((w) => !roomList.includes(rooms.roomAt({ x: w.x + w.nx * 0.3, z: w.z + w.nz * 0.3 })));
	}

	if (roomList === null) {
		if (surface === 'floor') p.finFloor = id;
		else if (surface === 'wall') p.finWall = id;
		else p.finCeiling = id;
		// every room follows the apartment again
		for (const f of p.finRooms) setSurfaceOf(f, surface, '');
	} else {
		for (const room of roomList) {
			const detected = rooms.rooms[room];
			if (!detected) continue;
			let f = roomOverride(p, rooms, room);
			if (!f) {
				f = { x: detected.point.x, z: detected.point.z, floor: '', wall: '', ceiling: '', turn: 0 };
				p.finRooms.push(f);
			}
			// an empty choice of a room means "like the apartment": a taken-off covering has to stay off, so a marker is kept
			setSurfaceOf(f, surface, id || FINISH_NONE);
		}
	}

	tidy(p);
	const word = SURFACE_WORD[surface];
	const message =
		roomList === null
			? id
				? `Покриття покладено в усій квартирі (${word}).`
				: `Покриття знято в усій квартирі (${word}).`
			: id
				? `Покриття покладено (${word}).`
				: `Покриття знято (${word}).`;
	return { project: p, message };
}

/** Lays a covering (or "" to take it off, leaving the wall bare) on the one wall that was clicked. */
export function applyWallFinish(project: VroomProject, wall: VroomWallFinish): EditResult {
	if (wall.id && !findFinish(wall.id)) return { error: 'Такого покриття немає в каталозі.' };
	const p = cloneProject(project);
	p.finWalls = p.finWalls.filter((w) => !(Math.hypot(w.x - wall.x, w.z - wall.z) < 0.15 && w.nx * wall.nx + w.nz * wall.nz > 0.9));
	p.finWalls.push({ x: wall.x, z: wall.z, nx: wall.nx, nz: wall.nz, id: wall.id || FINISH_NONE });
	return { project: p, message: wall.id ? 'Покриття покладено на стіну.' : 'Покриття знято зі стіни.' };
}

/** Takes the own covering of the wall off the record: the wall follows its room again. */
export function resetWallFinish(project: VroomProject, wall: { x: number; z: number; nx: number; nz: number }): EditResult {
	const p = cloneProject(project);
	const before = p.finWalls.length;
	p.finWalls = p.finWalls.filter((w) => !(Math.hypot(w.x - wall.x, w.z - wall.z) < 0.15 && w.nx * wall.nx + w.nz * wall.nz > 0.9));
	if (p.finWalls.length === before) return { error: 'У цієї стіни немає власного покриття.' };
	return { project: p, message: 'Стіна знову як уся кімната.' };
}

/** Turns the pattern of the floor and the ceiling: for the whole apartment (room < 0) or for one room. */
export function setFinishTurn(project: VroomProject, rooms: VroomRooms, turn: 1 | 2, room: number): EditResult {
	const p = cloneProject(project);
	if (room < 0) {
		p.finTurn = turn;
		for (const f of p.finRooms) f.turn = 0;
	} else {
		const detected = rooms.rooms[room];
		if (!detected) return { error: 'Кімнату не знайдено.' };
		let f = roomOverride(p, rooms, room);
		if (!f) {
			f = { x: detected.point.x, z: detected.point.z, floor: '', wall: '', ceiling: '', turn: 0 };
			p.finRooms.push(f);
		}
		f.turn = turn;
	}
	tidy(p);
	return { project: p, message: turn === 1 ? 'Візерунок уздовж від дверей.' : 'Візерунок упоперек.' };
}

/** Takes every covering off the floor (the apartment-wide ones, the rooms' and the walls' own). */
export function clearFinishes(project: VroomProject): EditResult {
	const p = cloneProject(project);
	p.finFloor = '';
	p.finWall = '';
	p.finCeiling = '';
	p.finTurn = 1;
	p.finRooms = [];
	p.finWalls = [];
	return { project: p, message: 'Усе оздоблення поверху скинуто.' };
}
