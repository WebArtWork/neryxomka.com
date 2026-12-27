/**
 * The VRoom editor model, ported from the Unity app (IT-Kamianets/VRoom, ApartmentWallBuilder*.cs).
 *
 * Coordinates are VRoom plan space, exactly as the Unity app keeps them: metres, x and z on the ground
 * (Unity's left-handed axes), y up. The 3D ITKP scene document stores these values unchanged in
 * metadata.properties.vroom of every object, next to the right-handed transforms any ITKP viewer reads
 * (see vroom-scene.ts and docs/vroom/VROOM-DEVELOPERS.md).
 */

/** A door or a window. pos = centre along the wall from its start, sill = height of the bottom edge. */
export interface VroomOpening {
	pos: number;
	width: number;
	sill: number;
	height: number;
	window: boolean;
	/** a door that is shut */
	closed: boolean;
	/** the door's hinge is at the end of the opening (else at its start) */
	hingeEnd: boolean;
	/** the door swings to the other side of the wall */
	swingBack: boolean;
}

/**
 * One exterior wall. The walls form a chain: the first one starts at the project origin (ox, oz) and runs
 * along heading h0; every next wall starts where the previous one ended and turns by 180 - angle of the
 * previous wall. angle is the interior (right) corner angle: 90 = a right angle, 270 = the contour turns
 * outwards, so the contour runs counter-clockwise seen from above.
 */
export interface VroomWall {
	width: number;
	height: number;
	angle: number;
	openings: VroomOpening[];
}

/** An interior wall between two points of the plan. */
export interface VroomInner {
	x1: number;
	z1: number;
	x2: number;
	z2: number;
	height: number;
	thickness: number;
	openings: VroomOpening[];
}

/** The name of a room, shown at a point inside it (rooms themselves are found from the walls). */
export interface VroomRoomLabel {
	x: number;
	z: number;
	name: string;
}

/** A piece of furniture: a GLB model from Assetra standing at (x, y, z), turned by angle degrees (Unity yaw). */
export interface VroomPiece {
	title: string;
	url: string;
	x: number;
	y: number;
	z: number;
	angle: number;
}

/** Networks: 0 electrical, 1 water, 2 heating and ventilation, 3 gas, 4 low voltage. */
export type VroomNetwork = 0 | 1 | 2 | 3 | 4;

/** One piece of a utility network (a socket, a lamp, a riser, a radiator...). */
export interface VroomInfraItem {
	id: number;
	net: VroomNetwork;
	kind: string;
	x: number;
	z: number;
	h: number;
	/** the wall normal the piece faces */
	nx: number;
	nz: number;
	/** width of a radiator */
	w: number;
	/** a socket: how many sockets share one frame (0 or 1 = single, 2 = double, 3 = triple...) */
	gang: number;
}

/** 0 = the ready layout of the 3A plan, 1 = laid out automatically (and editable), 2 = none. */
export type VroomInfraMode = 0 | 1 | 2;

/** A covering of one room, found by a point inside it. turn: 0 = like the apartment, 1 = the pattern runs along the way in from the door, 2 = across. */
export interface VroomRoomFinish {
	x: number;
	z: number;
	floor: string;
	wall: string;
	ceiling: string;
	turn: number;
}

/** One wall of a room with a covering of its own: a point on its surface and the direction out of it into the room. */
export interface VroomWallFinish {
	x: number;
	z: number;
	nx: number;
	nz: number;
	id: string;
}

/**
 * One floor (storey) of a building, the same fields as the Unity `Project` class: the apartment plan with its
 * walls, rooms, furniture, networks and finishes. A building is a stack of these (see VroomBuilding); every
 * editor works on one of them at a time.
 */
export interface VroomProject {
	name: string;
	/** the name of this floor ("Поверх 1", "Цоколь"...); empty on a single-floor project */
	floorName: string;
	walls: VroomWall[];
	closed: boolean;
	ox: number;
	oz: number;
	h0: number;
	inner: VroomInner[];
	rooms: VroomRoomLabel[];
	furniture: VroomPiece[];
	infra: VroomInfraItem[];
	infraMode: VroomInfraMode;
	/** a fingerprint of the plan the automatic layout was made for */
	infraSig: string;
	/** the networks were edited by hand: the automatic layout leaves them alone */
	infraManual: boolean;
	/** apartment-wide coverings (catalog ids); a room or a wall may have its own */
	finFloor: string;
	finWall: string;
	finCeiling: string;
	finTurn: number;
	finRooms: VroomRoomFinish[];
	finWalls: VroomWallFinish[];
	coachSeen: boolean;
}

/**
 * A building: floors from the bottom up (floors[0] is the ground floor and always exists). Floors are stacked
 * in 3D: floor i stands on floor i-1 plus a slab (see floorElevation).
 */
export interface VroomBuilding {
	name: string;
	floors: VroomProject[];
}

/** Thickness of the slab between two floors, metres. */
export const VROOM_SLAB = 0.2;

/** The clear height of a floor: its tallest wall (2.7 m when it has none). */
export function floorHeight(floor: VroomProject): number {
	let height = 0;
	for (const wall of floor.walls) height = Math.max(height, wall.height);
	for (const wall of floor.inner) height = Math.max(height, wall.height);
	return height > 0 ? height : 2.7;
}

/** The height of the ground of floor `index` above the ground floor, metres. */
export function floorElevation(building: VroomBuilding, index: number): number {
	let y = 0;
	for (let i = 0; i < index && i < building.floors.length; i++) y += floorHeight(building.floors[i]) + VROOM_SLAB;
	return y;
}

export const DEFAULT_FLOOR_NAMES = ['Перший поверх', 'Другий поверх', 'Третій поверх'];

export function defaultFloorName(index: number): string {
	return DEFAULT_FLOOR_NAMES[index] ?? `Поверх ${index + 1}`;
}

/** Thickness of the exterior walls (the Unity default). */
export const VROOM_WALL_THICKNESS = 0.3;

export function emptyVroomProject(name: string, floorName = ''): VroomProject {
	return {
		name,
		floorName,
		walls: [],
		closed: false,
		ox: 0,
		oz: 0,
		h0: 0,
		inner: [],
		rooms: [],
		furniture: [],
		infra: [],
		infraMode: 2,
		infraSig: '',
		infraManual: false,
		finFloor: '',
		finWall: '',
		finCeiling: '',
		finTurn: 1,
		finRooms: [],
		finWalls: [],
		coachSeen: false,
	};
}

export function emptyVroomBuilding(name: string): VroomBuilding {
	return { name, floors: [emptyVroomProject(name)] };
}

/** The edit modes of /property/:id/3d/:editMode, one per edit tab of VRoom (finish = Оздоблення). */
export type VroomEditMode = 'walls' | 'furniture' | 'infra' | 'finish';

export const VROOM_EDIT_MODES: readonly VroomEditMode[] = ['walls', 'furniture', 'infra', 'finish'];

export function isVroomEditMode(value: string | null | undefined): value is VroomEditMode {
	return !!value && (VROOM_EDIT_MODES as readonly string[]).includes(value);
}
