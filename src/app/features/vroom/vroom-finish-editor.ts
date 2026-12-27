import { computed, signal } from '@angular/core';
import { FinishSurface, findFinish } from './vroom-finish-catalog';
import {
	applyFinish,
	applyWallFinish,
	clearFinishes,
	finishGet,
	finishTurnOf,
	resetWallFinish,
	setFinishTurn,
} from './vroom-finish';
import {
	FinishSelection,
	WallRun,
	buildFinishSurfaces,
	findWallRun,
} from './vroom-finish-surfaces';
import { Vec2 } from './vroom-geometry';
import { VroomRooms, roomTitle, roomsOf } from './vroom-rooms';
import { EditResult, VroomHistory, isError } from './vroom-walls';
import { VroomProject, VroomWallFinish, floorHeight } from './vroom.interface';

/** The finish editor's reach for a click on a wall in the plan view (metres from the wall face). */
const WALL_PICK = 0.45;

/**
 * The state of the finishes editor (the "Оздоблення" tab of VRoom), shared by the picking overlay and the side
 * panel. Like the walls editor it does not own the project: it reads it through `project` and hands every change
 * to `commit`, so the page keeps one draft and its dirty flag.
 */
export class VroomFinishEditor {
	readonly surface = signal<FinishSurface>('floor');
	/** "" = every category */
	readonly category = signal('');
	/** the catalog id of the card chosen */
	readonly pick = signal('');
	/** walls: lay it on the clicked wall only, or on every wall of the room */
	readonly wallScope = signal<'wall' | 'room'>('wall');
	/** the room chosen (a point inside it, so the choice survives when the plan changes) */
	readonly roomPoint = signal<Vec2 | null>(null);
	/** the wall chosen: a point on its surface and the direction into the room */
	readonly wall = signal<{ x: number; z: number; nx: number; nz: number } | null>(null);
	/** show the ceilings in the 3D view */
	readonly showCeiling = signal(false);
	readonly message = signal('');
	readonly error = signal(false);
	/** bumps after every history change, for the undo and redo buttons */
	readonly historyVersion = signal(0);


	constructor(
		readonly project: () => VroomProject | null,
		private readonly _commit: (project: VroomProject) => void,
		/** shared by all editors of the page: a step holds the whole floor */
		private readonly _history: VroomHistory,
	) {}

	/** The rooms of the floor being edited. */
	readonly rooms = computed<VroomRooms | null>(() => {
		const project = this.project();
		return project ? roomsOf(project) : null;
	});

	/** The index of the room chosen (-1 = none). */
	readonly room = computed(() => {
		const rooms = this.rooms();
		const point = this.roomPoint();
		return rooms && point ? rooms.roomAt(point) : -1;
	});

	readonly roomLabel = computed(() => {
		const rooms = this.rooms();
		const room = this.room();
		return rooms && room >= 0 ? roomTitle(rooms, room) : '';
	});

	/** the room names for a list: index, title */
	readonly roomList = computed(() => {
		const rooms = this.rooms();
		return rooms ? rooms.rooms.map((_, i) => ({ index: i, title: roomTitle(rooms, i) })) : [];
	});

	private readonly _runs = computed<WallRun[]>(() => {
		const project = this.project();
		const rooms = this.rooms();
		return project && rooms ? buildFinishSurfaces(project, rooms, { ceilings: false }).runs : [];
	});

	/** The records of the chosen wall's own covering: anywhere on the same wall face, as the renderer reads them. */
	private readonly _ownRecords = computed<VroomWallFinish[]>(() => {
		const project = this.project();
		const rooms = this.rooms();
		const wall = this.wall();
		if (!project || !rooms || !wall || !project.finWalls.length) return [];
		const runs = this._runs();
		const runOf = (w: { x: number; z: number; nx: number; nz: number }) =>
			findWallRun(runs, rooms, { x: w.x, z: w.z }, { x: w.nx, z: w.nz });
		const chosen = runOf(wall);
		return chosen < 0 ? [] : project.finWalls.filter((w) => runOf(w) === chosen);
	});

	/** True when the chosen wall has a covering of its own. */
	readonly wallHasOwn = computed(() => this._ownRecords().length > 0);

	/** The selection for the highlight in the renderer. */
	readonly selection = computed<FinishSelection | null>(() => ({
		surface: this.surface(),
		roomPoint: this.roomPoint(),
		wall: this.wall(),
		wholeRoom: this.wallScope() === 'room',
	}));

	/** The id of the covering the chosen room has on the current surface ("" = none). */
	readonly currentId = computed(() => {
		const project = this.project();
		const rooms = this.rooms();
		const room = this.room();
		if (!project || !rooms || room < 0) return '';
		return finishGet(project, rooms, room, this.surface());
	});

	/** How the pattern runs in the chosen room (or in the apartment): 1 along from the door, 2 across. */
	readonly turn = computed(() => {
		const project = this.project();
		const rooms = this.rooms();
		if (!project || !rooms) return 1;
		return finishTurnOf(project, rooms, this.room());
	});

	get canUndo(): boolean {
		this.historyVersion();
		return this._history.canUndo;
	}

	get canRedo(): boolean {
		this.historyVersion();
		return this._history.canRedo;
	}

	/** Lays the card on the wall alone (the wall scope) rather than the room. */
	get wallOnly(): boolean {
		return this.surface() === 'wall' && this.wallScope() === 'wall';
	}

	/** True when something is chosen that a covering can be laid on now. */
	get hasTarget(): boolean {
		return this.wallOnly ? !!this.wall() : this.room() >= 0;
	}

	say(message: string, error = false): void {
		this.message.set(message);
		this.error.set(error);
	}

	setSurface(surface: FinishSurface): void {
		if (this.surface() === surface) return;
		this.surface.set(surface);
		this.category.set('');
		this.pick.set('');
		this.wall.set(null);
		this.say('');
	}

	// ------------------------------------------------------------------ picking

	/** A click on the floor (or under the ceiling) at a plan point chooses the room there. */
	selectRoomAt(p: Vec2): boolean {
		const rooms = this.rooms();
		if (!rooms) return false;
		const index = rooms.roomAt(p);
		if (index < 0) return false;
		this.roomPoint.set(rooms.rooms[index].point);
		this.wall.set(null);
		this.say('');
		return true;
	}

	/** A click on a wall face (a point on it, the direction into the room) chooses that wall and its room. */
	selectWallAt(point: Vec2, normal: Vec2): boolean {
		const rooms = this.rooms();
		if (!rooms) return false;
		const room = rooms.roomAt({ x: point.x + normal.x * 0.3, z: point.z + normal.z * 0.3 });
		if (room < 0) return false;
		// the end of a free-standing wall takes no covering
		if (findWallRun(this._runs(), rooms, point, normal) < 0) return false;
		this.roomPoint.set(rooms.rooms[room].point);
		this.wall.set({ x: point.x, z: point.z, nx: normal.x, nz: normal.z });
		this.say('');
		return true;
	}

	/** The plan view has no raycast: the wall face nearest to the ground point is chosen. */
	selectNearestWall(p: Vec2): boolean {
		const project = this.project();
		const rooms = this.rooms();
		if (!project || !rooms || !rooms.ok) return false;
		const runs = this._runs();
		let best: { run: WallRun; t: number; d: number } | null = null;
		for (const run of runs) {
			const rx = p.x - run.o.x;
			const rz = p.z - run.o.z;
			const t = Math.min(Math.max(rx * run.dir.x + rz * run.dir.z, run.t0), run.t1);
			const lateral = rx * run.n.x + rz * run.n.z - run.half;
			const along = Math.abs(rx * run.dir.x + rz * run.dir.z - t);
			const d = Math.hypot(lateral, along);
			// the pointer has to be on the room side of the face (or in the wall itself)
			if (lateral < -run.half * 2 - 0.05 || d > WALL_PICK) continue;
			if (!best || d < best.d) best = { run, t, d };
		}
		if (!best) return false;
		const { run, t } = best;
		const point = {
			x: run.o.x + run.dir.x * t + run.n.x * run.half,
			z: run.o.z + run.dir.z * t + run.n.z * run.half,
		};
		return this.selectWallAt(point, run.n);
	}

	/** The room's ceiling height: where a click on the ceiling plane lands. */
	ceilingHeight(): number {
		const project = this.project();
		return project ? floorHeight(project) - 0.03 : 2.67;
	}

	// ------------------------------------------------------------------ edits

	private _run(result: EditResult): boolean {
		const current = this.project();
		if (isError(result)) {
			this.say(result.error, true);
			return false;
		}
		if (current) this._history.push(current);
		this.historyVersion.update((v) => v + 1);
		this._commit(result.project);
		this.say(result.message);
		return true;
	}

	/** Lays the chosen card: on the wall, on the room, or (whole) in the whole apartment. */
	apply(whole: boolean): boolean {
		const project = this.project();
		const rooms = this.rooms();
		const id = this.pick();
		if (!project || !rooms) return false;
		if (!findFinish(id)) {
			this.say('Спершу оберіть покриття в каталозі.', true);
			return false;
		}
		const surface = this.surface();
		if (whole) return this._run(applyFinish(project, rooms, surface, id, null));
		if (!this.hasTarget) {
			this.say(surface === 'wall' ? 'Клацніть по стіні в квартирі.' : 'Клацніть по підлозі кімнати в квартирі.', true);
			return false;
		}
		const wall = this.wall();
		if (this.wallOnly && wall) return this._run(applyWallFinish(project, { ...wall, id }, this._ownRecords()));
		return this._run(applyFinish(project, rooms, surface, id, [this.room()]));
	}

	/** Chooses a card; with a room or wall already chosen it is laid at once (as in VRoom). */
	choose(id: string): void {
		this.pick.set(id);
		if (this.hasTarget) this.apply(false);
	}

	/** Takes the covering off the chosen wall (it stays bare) or room. */
	clearSelected(): boolean {
		const project = this.project();
		const rooms = this.rooms();
		if (!project || !rooms) return false;
		const wall = this.wall();
		if (this.wallOnly && wall) return this._run(applyWallFinish(project, { ...wall, id: '' }, this._ownRecords()));
		const room = this.room();
		if (room < 0) {
			this.say('Спершу виберіть кімнату.', true);
			return false;
		}
		return this._run(applyFinish(project, rooms, this.surface(), '', [room]));
	}

	/** The chosen wall follows its room again. */
	resetWall(): boolean {
		const project = this.project();
		const wall = this.wall();
		if (!project || !wall) return false;
		return this._run(resetWallFinish(project, this._ownRecords()));
	}

	setTurn(turn: 1 | 2): boolean {
		const project = this.project();
		const rooms = this.rooms();
		if (!project || !rooms) return false;
		return this._run(setFinishTurn(project, rooms, turn, this.room()));
	}

	/** Takes every covering off the floor. */
	clearAll(): boolean {
		const project = this.project();
		if (!project) return false;
		return this._run(clearFinishes(project));
	}

	// ------------------------------------------------------------------ history

	undo(): void {
		const current = this.project();
		const prev = current ? this._history.undo(current) : null;
		if (!prev) {
			this.say('Більше нічого скасовувати.');
			return;
		}
		this.historyVersion.update((v) => v + 1);
		this._commit(prev);
		this.say('Скасовано.');
	}

	redo(): void {
		const current = this.project();
		const next = current ? this._history.redo(current) : null;
		if (!next) {
			this.say('Нічого повертати.');
			return;
		}
		this.historyVersion.update((v) => v + 1);
		this._commit(next);
		this.say('Повернуто.');
	}

	/** Forget the history and the choice (another project or floor was opened). */
	reset(): void {
		this._history.clear();
		this.historyVersion.update((v) => v + 1);
		this.roomPoint.set(null);
		this.wall.set(null);
		this.say('');
	}
}
