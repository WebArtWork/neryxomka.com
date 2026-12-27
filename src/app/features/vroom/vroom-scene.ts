/**
 * A VRoom project as a 3D ITKP scene document (3d-scene-schema 1.1.0) and back.
 *
 * Every object of the document carries two things:
 * - the generic part any ITKP engine reads: type, transform (metres, right-handed, Y up: the Three.js
 *   space), boundary or asset, so a plain ITKP viewer shows walls, openings, a floor, rooms and furniture;
 * - metadata.properties.vroom: the editor fields of that object exactly as the Unity app keeps them
 *   (VRoom plan space, see vroom.interface.ts). These are the source of truth: vroomFromScene reads only
 *   them, so a project survives a round trip through either app without loss.
 *
 * VRoom plan space is Unity's left-handed space, so a point (x, y, z) of the plan is (x, y, -z) in the
 * document. docs/vroom/VROOM-DEVELOPERS.md describes the same mapping for the Unity side.
 */
import type { SceneDocument, SceneObjectData, SemanticLabel } from '@wawjs/3d-threejs-scene';
import { contourPoints, distance, wallHeadings } from './vroom-geometry';
import {
	VroomBuilding,
	VroomInfraItem,
	VroomInner,
	VroomOpening,
	VroomPiece,
	VroomProject,
	VroomRoomFinish,
	VroomRoomLabel,
	VroomWall,
	VroomWallFinish,
	defaultFloorName,
	emptyVroomProject,
	floorElevation,
} from './vroom.interface';

export const VROOM_SCENE_FORMAT = 1;
export const VROOM_SCHEMA_VERSION = '1.1.0';
export const VROOM_ROOT_ID = 'vroom-apartment';

const NETWORK_TAGS = ['electrical', 'water', 'heating-ventilation', 'gas', 'low-voltage'];
const deg = Math.PI / 180;

/**
 * Fields of the root object (floor 0) and of every extra floor group (floors 1...): the floor-wide values of
 * a VroomProject. Floor 0 keeps them on the root, exactly as before floors existed.
 */
interface FloorProps {
	closed: boolean;
	ox: number;
	oz: number;
	h0: number;
	infraMode: number;
	infraSig: string;
	infraManual: boolean;
	finFloor: string;
	finWall: string;
	finCeiling: string;
	finTurn: number;
	coachSeen: boolean;
	floorName: string;
}

interface RootProps extends FloorProps {
	format: number;
	/** how many floors the building has */
	floors: number;
}

type ExteriorProps = { part: 'exterior'; index: number } & Omit<VroomWall, 'openings'>;
type InnerProps = { part: 'inner'; index: number } & Omit<VroomInner, 'openings'>;
type OpeningProps = { part: 'opening'; index: number } & VroomOpening;
type RoomProps = { part: 'room'; index: number } & VroomRoomLabel;
type PieceProps = { part: 'piece'; index: number } & VroomPiece;
type InfraProps = { part: 'infra' } & VroomInfraItem;
type FinRoomProps = { part: 'finroom'; index: number } & VroomRoomFinish;
type FinWallProps = { part: 'finwall'; index: number } & VroomWallFinish;
type FloorGroupProps = { part: 'floor'; index: number } & FloorProps;

const yaw = (radians: number) => ({ x: 0, y: Math.sin(radians / 2), z: 0, w: Math.cos(radians / 2) });
const identity = () => ({ x: 0, y: 0, z: 0, w: 1 });
const at = (x: number, y: number, z: number) => ({ x, y, z: -z });
const rect = (w: number, h: number) => [
	{ x: 0, y: 0 },
	{ x: w, y: 0 },
	{ x: w, y: h },
	{ x: 0, y: h },
];

function opening(op: VroomOpening, parentId: string, index: number, lv: { level?: number }): SceneObjectData {
	const props: OpeningProps = { part: 'opening', index, ...op };

	return {
		id: `${parentId}-op-${index}`,
		name: op.window ? 'Window' : 'Door',
		type: op.window ? 'WINDOW_FRAME' : 'DOOR_FRAME',
		parentId,
		transform: { position: { x: op.pos - op.width / 2, y: op.window ? op.sill : 0, z: 0 }, rotation: identity() },
		boundary: rect(op.width, op.height),
		metadata: { tags: ['vroom:opening'], properties: { vroom: { ...props, ...lv } } },
	};
}

function floorProps(project: VroomProject): FloorProps {
	return {
		closed: project.closed,
		ox: project.ox,
		oz: project.oz,
		h0: project.h0,
		infraMode: project.infraMode,
		infraSig: project.infraSig,
		infraManual: project.infraManual,
		finFloor: project.finFloor,
		finWall: project.finWall,
		finCeiling: project.finCeiling,
		finTurn: project.finTurn,
		coachSeen: project.coachSeen,
		floorName: project.floorName,
	};
}

/**
 * The building as a scene document. sceneId is the project id; createdAt is kept when given.
 *
 * Floor 0 is written exactly as a single-floor project always was (ids wall-0, inner-1, root fields...).
 * Floor n >= 1 lives in a GROUP object `floor-n` (standing at the floor's elevation) whose children carry the
 * ids `fn-wall-0`..., and every vroom object has `level` = its floor (omitted on floor 0).
 */
export function vroomToScene(
	building: VroomBuilding,
	sceneId: string,
	createdAt = new Date().toISOString(),
): SceneDocument {
	const objects: SceneObjectData[] = [];
	const first = building.floors[0];
	const root: RootProps = { format: VROOM_SCENE_FORMAT, floors: building.floors.length, ...floorProps(first) };

	objects.push({
		id: VROOM_ROOT_ID,
		name: building.name,
		type: 'GROUP',
		transform: { position: { x: 0, y: 0, z: 0 }, rotation: identity() },
		metadata: { tags: ['vroom:apartment'], properties: { vroom: root } },
	});

	building.floors.forEach((floor, level) => {
		let parentId = VROOM_ROOT_ID;
		let prefix = '';
		if (level > 0) {
			parentId = `floor-${level}`;
			prefix = `f${level}-`;
			const props: FloorGroupProps = { part: 'floor', index: level, ...floorProps(floor) };
			objects.push({
				id: parentId,
				name: floor.floorName || defaultFloorName(level),
				type: 'GROUP',
				parentId: VROOM_ROOT_ID,
				transform: { position: { x: 0, y: floorElevation(building, level), z: 0 }, rotation: identity() },
				metadata: { tags: ['vroom:floor'], properties: { vroom: props } },
			});
		}

		floorObjects(floor, level, parentId, prefix, objects);
	});

	return {
		schemaVersion: VROOM_SCHEMA_VERSION,
		sceneId,
		createdAt,
		updatedAt: new Date().toISOString(),
		units: 'meters',
		coordinateSystem: 'right-handed-y-up',
		origin: { position: { x: 0, y: 0, z: 0 }, rotation: identity() },
		objects,
		metadata: { tags: ['vroom'], properties: { vroom: { format: VROOM_SCENE_FORMAT, floors: building.floors.length } } },
	};
}

/** Adds the objects of one floor. Every vroom field set gets `level` when the floor is not the ground floor. */
function floorObjects(
	project: VroomProject,
	level: number,
	rootId: string,
	prefix: string,
	objects: SceneObjectData[],
): void {
	const points = contourPoints(project);
	const headings = wallHeadings(project);
	const lv = level > 0 ? { level } : {};

	project.walls.forEach((wall, index) => {
		const a = points[index];
		const b = points[index + 1];
		const length = distance(a, b);
		// closing the contour may pull the last corner to the start: that wall runs to where it really ends
		const pulled = project.closed && index === project.walls.length - 1 && length > 0.001;
		const heading = pulled ? Math.atan2(b.z - a.z, b.x - a.x) : headings[index] * deg;
		const id = `${prefix}wall-${index}`;
		const props: ExteriorProps = { part: 'exterior', index, width: wall.width, height: wall.height, angle: wall.angle };
		objects.push({
			id,
			name: `Wall ${index + 1}`,
			type: 'WALL_FACE',
			parentId: rootId,
			transform: { position: at(a.x, 0, a.z), rotation: yaw(heading) },
			boundary: rect(Math.max(length, 0.01), wall.height),
			metadata: { tags: ['vroom:wall', 'exterior'], properties: { vroom: { ...props, ...lv } } },
		});
		(wall.openings ?? []).forEach((op, k) => objects.push(opening(op, id, k, lv)));
	});

	project.inner.forEach((wall, index) => {
		const { openings, ...rest } = wall;
		const id = `${prefix}inner-${index}`;
		const length = Math.hypot(wall.x2 - wall.x1, wall.z2 - wall.z1);
		const props: InnerProps = { part: 'inner', index, ...rest };
		objects.push({
			id,
			name: `Interior wall ${index + 1}`,
			type: 'WALL_FACE',
			parentId: rootId,
			transform: { position: at(wall.x1, 0, wall.z1), rotation: yaw(Math.atan2(wall.z2 - wall.z1, wall.x2 - wall.x1)) },
			boundary: rect(Math.max(length, 0.01), wall.height),
			metadata: { tags: ['vroom:wall', 'interior'], properties: { vroom: { ...props, ...lv } } },
		});
		(openings ?? []).forEach((op, k) => objects.push(opening(op, id, k, lv)));
	});

	// The floor is derived from the walls (no vroom fields): it lies flat, its local -Z points up, so a
	// local (x, y) is the document's (x, 0, y), that is the plan point (x, -y).
	if (project.closed && project.walls.length >= 3) {
		objects.push({
			id: `${prefix}floor`,
			name: 'Floor',
			type: 'FLOOR',
			parentId: rootId,
			transform: { position: { x: 0, y: 0, z: 0 }, rotation: { x: Math.SQRT1_2, y: 0, z: 0, w: Math.SQRT1_2 } },
			boundary: points.slice(0, -1).map((p) => ({ x: p.x, y: -p.z })),
			metadata: { tags: ['vroom:derived'] },
		});
	}

	project.rooms.forEach((room, index) => {
		const props: RoomProps = { part: 'room', index, ...room };
		objects.push({
			id: `${prefix}room-${index}`,
			name: room.name,
			type: 'ROOM',
			parentId: rootId,
			transform: { position: at(room.x, 0, room.z), rotation: identity() },
			metadata: { tags: ['vroom:room'], properties: { vroom: { ...props, ...lv } } },
		});
	});

	// A GLB model turned by Unity yaw `angle` faces the same way in the right-handed space when turned
	// by 180 - angle: glTF to Unity mirrors X, Unity to the document mirrors Z, together a half turn.
	project.furniture.forEach((piece, index) => {
		const props: PieceProps = { part: 'piece', index, ...piece };
		objects.push({
			id: `${prefix}piece-${index}`,
			name: piece.title,
			type: 'PROP',
			parentId: rootId,
			transform: { position: at(piece.x, piece.y, piece.z), rotation: yaw((180 - piece.angle) * deg) },
			asset: piece.url,
			metadata: { tags: ['vroom:piece', 'assetra'], properties: { vroom: { ...props, ...lv } } },
		});
	});

	// A network piece faces the wall normal (nx, nz) of the plan; an object faces its local -Z.
	project.infra.forEach((item) => {
		const props: InfraProps = { part: 'infra', ...item };
		objects.push({
			id: `${prefix}infra-${item.id}`,
			name: item.kind,
			type: 'MARKER',
			parentId: rootId,
			transform: { position: at(item.x, item.h, item.z), rotation: yaw(Math.atan2(-item.nx, item.nz)) },
			metadata: {
				tags: ['vroom:infra', `net:${NETWORK_TAGS[item.net] ?? item.net}`, `kind:${item.kind}`],
				properties: { vroom: { ...props, ...lv } },
			},
		});
	});

	project.finRooms.forEach((fin, index) => {
		const props: FinRoomProps = { part: 'finroom', index, ...fin };
		objects.push({
			id: `${prefix}finish-room-${index}`,
			name: 'Finish',
			type: 'MARKER',
			parentId: rootId,
			transform: { position: at(fin.x, 0, fin.z), rotation: identity() },
			metadata: { tags: ['vroom:finish'], properties: { vroom: { ...props, ...lv } } },
		});
	});

	project.finWalls.forEach((fin, index) => {
		const props: FinWallProps = { part: 'finwall', index, ...fin };
		objects.push({
			id: `${prefix}finish-wall-${index}`,
			name: 'Finish',
			type: 'MARKER',
			parentId: rootId,
			transform: { position: at(fin.x, 0, fin.z), rotation: identity() },
			metadata: { tags: ['vroom:finish'], properties: { vroom: { ...props, ...lv } } },
		});
	});
}

/** The parts this editor reads and writes; everything else in a scene belongs to someone else. */
const OWN_PARTS = ['exterior', 'inner', 'opening', 'room', 'piece', 'infra', 'finroom', 'finwall', 'floor'];

/**
 * `next` with everything of the stored scene that this editor does not know: objects of other apps (unless what they
 * were attached to is gone), scene fields and metadata.
 */
export function keepForeign(stored: SceneDocument | null | undefined, next: SceneDocument): SceneDocument {
	if (!stored) return next;
	const ids = new Set(next.objects.map((object) => object.id));
	let rest = (stored.objects ?? []).filter((object) => {
		if (object.id === VROOM_ROOT_ID || ids.has(object.id) || object.metadata?.tags?.includes('vroom:derived')) return false;
		const props = vroomProps(object);
		return !props || !OWN_PARTS.includes(str(props['part']));
	});
	const kept: SceneObjectData[] = [];
	// parents first: a kept object may hang on another kept one
	for (;;) {
		const ready = rest.filter((object) => !object.parentId || ids.has(object.parentId));
		if (!ready.length) break;
		for (const object of ready) ids.add(object.id);
		kept.push(...ready);
		rest = rest.filter((object) => !ready.includes(object));
	}

	return {
		...stored,
		...next,
		objects: [...next.objects, ...kept],
		metadata: {
			...stored.metadata,
			...next.metadata,
			tags: [...new Set([...(stored.metadata?.tags ?? []), ...(next.metadata?.tags ?? [])])],
			properties: { ...stored.metadata?.properties, ...next.metadata?.properties },
		},
	};
}

// ------------------------------------------------------------------ reading

const num = (value: unknown, fallback = 0): number =>
	typeof value === 'number' && Number.isFinite(value) ? value : fallback;
const bool = (value: unknown): boolean => value === true;
const str = (value: unknown): string => (typeof value === 'string' ? value : '');

type Entry = { object: SceneObjectData; p: Record<string, unknown> };

function vroomProps(object: SceneObjectData): Record<string, unknown> | null {
	const value = object.metadata?.properties?.['vroom'];
	return value && typeof value === 'object' ? (value as Record<string, unknown>) : null;
}

function readOpening(p: Record<string, unknown>): VroomOpening {
	return {
		pos: num(p['pos']),
		width: num(p['width'], 0.9),
		sill: num(p['sill']),
		height: num(p['height'], 2.1),
		window: bool(p['window']),
		closed: bool(p['closed']),
		hingeEnd: bool(p['hingeEnd']),
		swingBack: bool(p['swingBack']),
	};
}

const byIndex = (a: Entry, b: Entry) => num(a.p['index']) - num(b.p['index']);

/** Reads the floor-wide fields (the root's for floor 0, a floor group's for the others). */
function readFloorProps(project: VroomProject, rp: Record<string, unknown>): void {
	project.closed = bool(rp['closed']);
	project.ox = num(rp['ox']);
	project.oz = num(rp['oz']);
	project.h0 = num(rp['h0']);
	project.infraMode = num(rp['infraMode'], 2) as VroomProject['infraMode'];
	project.infraSig = str(rp['infraSig']);
	project.infraManual = bool(rp['infraManual']);
	project.finFloor = str(rp['finFloor']);
	project.finWall = str(rp['finWall']);
	project.finCeiling = str(rp['finCeiling']);
	project.finTurn = num(rp['finTurn'], 1);
	project.coachSeen = bool(rp['coachSeen']);
	project.floorName = str(rp['floorName']);
}

/** One floor from the objects that belong to it. */
function readFloor(all: Entry[], level: number, name: string, props: Record<string, unknown> | null): VroomProject {
	const project = emptyVroomProject(name);
	if (props) readFloorProps(project, props);
	const entries = all.filter((e) => num(e.p['level']) === level);
	const openingsOf = (parentId: string) =>
		entries
			.filter((e) => e.p['part'] === 'opening' && e.object.parentId === parentId)
			.sort(byIndex)
			.map((e) => readOpening(e.p));

	project.walls = entries
		.filter((e) => e.p['part'] === 'exterior')
		.sort(byIndex)
		.map((e) => ({
			width: num(e.p['width']),
			height: num(e.p['height'], 2.7),
			angle: num(e.p['angle'], 90),
			openings: openingsOf(e.object.id),
		}));

	project.inner = entries
		.filter((e) => e.p['part'] === 'inner')
		.sort(byIndex)
		.map((e) => ({
			x1: num(e.p['x1']),
			z1: num(e.p['z1']),
			x2: num(e.p['x2']),
			z2: num(e.p['z2']),
			height: num(e.p['height'], 2.7),
			thickness: num(e.p['thickness'], 0.12),
			openings: openingsOf(e.object.id),
		}));

	project.rooms = entries
		.filter((e) => e.p['part'] === 'room')
		.sort(byIndex)
		.map((e) => ({ x: num(e.p['x']), z: num(e.p['z']), name: str(e.p['name']) || str(e.object.name) }));

	project.furniture = entries
		.filter((e) => e.p['part'] === 'piece')
		.sort(byIndex)
		.map((e) => ({
			title: str(e.p['title']) || str(e.object.name),
			url: str(e.p['url']) || str(e.object.asset),
			x: num(e.p['x']),
			y: num(e.p['y']),
			z: num(e.p['z']),
			angle: num(e.p['angle']),
		}));

	project.infra = entries
		.filter((e) => e.p['part'] === 'infra')
		.map((e) => ({
			id: num(e.p['id']),
			net: num(e.p['net']) as VroomInfraItem['net'],
			kind: str(e.p['kind']) || str(e.object.name),
			x: num(e.p['x']),
			z: num(e.p['z']),
			h: num(e.p['h']),
			nx: num(e.p['nx']),
			nz: num(e.p['nz']),
			w: num(e.p['w']),
			gang: num(e.p['gang']),
		}))
		.sort((a, b) => a.id - b.id);

	project.finRooms = entries
		.filter((e) => e.p['part'] === 'finroom')
		.sort(byIndex)
		.map((e) => ({
			x: num(e.p['x']),
			z: num(e.p['z']),
			floor: str(e.p['floor']),
			wall: str(e.p['wall']),
			ceiling: str(e.p['ceiling']),
			turn: num(e.p['turn']),
		}));

	project.finWalls = entries
		.filter((e) => e.p['part'] === 'finwall')
		.sort(byIndex)
		.map((e) => ({
			x: num(e.p['x']),
			z: num(e.p['z']),
			nx: num(e.p['nx']),
			nz: num(e.p['nz']),
			id: str(e.p['id']),
		}));

	return project;
}

/**
 * The building kept in a scene document. Objects without vroom fields (the floor, foreign objects) are skipped.
 * A document written before floors existed has one floor.
 */
export function vroomFromScene(doc: SceneDocument, fallbackName = ''): VroomBuilding {
	const all: Entry[] = doc.objects
		.map((object) => ({ object, p: vroomProps(object) }))
		.filter((entry): entry is Entry => !!entry.p);

	const root = doc.objects.find((object) => object.id === VROOM_ROOT_ID);
	const rp = root ? vroomProps(root) : null;
	const name = root?.name || fallbackName;

	const groups = all.filter((e) => e.p['part'] === 'floor').sort(byIndex);
	const levels = Math.max(
		1,
		num(rp?.['floors'], 1),
		...all.map((e) => num(e.p['level']) + 1),
		...groups.map((e) => num(e.p['index']) + 1),
	);

	const floors: VroomProject[] = [];
	for (let level = 0; level < levels; level++) {
		const group = groups.find((e) => num(e.p['index']) === level);
		const props = level === 0 ? rp : (group?.p ?? null);
		const floor = readFloor(all, level, name, props);
		// an empty saved name was cleared on purpose
		if (typeof props?.['floorName'] !== 'string' && levels > 1) floor.floorName = group?.object.name || defaultFloorName(level);
		floors.push(floor);
	}

	return { name, floors };
}

/** Semantic type of an object, for callers that do not import the scene package. */
export type VroomSemanticLabel = SemanticLabel;
