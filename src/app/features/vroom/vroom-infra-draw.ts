/**
 * Draws the utility networks with Three.js: proper symbols for every kind of piece (the white plate of a
 * socket with its holes, a switch rocker, a lamp, a riser, a radiator of its width with ribs and pipe stubs,
 * pipe stubs out of the wall...) in the colour of their network, and the cables and pipes between them. Ported
 * from the drawing half of ApartmentWallBuilder.AutoInfra.cs (WallFitting, Radiator, WallPipe, RiserPipe,
 * WallBox, CeilingLamp, RenderInfra). The renderer only owns the result; everything here is framework-free.
 *
 * Plan space (x, z on the ground, y up, Unity) maps to Three.js as (x, y, -z).
 */
import {
	BoxGeometry,
	BufferGeometry,
	CylinderGeometry,
	Group,
	Material,
	Mesh,
	MeshBasicMaterial,
	MeshStandardMaterial,
	Object3D,
	SphereGeometry,
	Vector3,
} from 'three';
import { VroomInfraItem, VroomProject } from './vroom.interface';
import { INFRA_HOT_COLOR, INFRA_NET_COLORS } from './vroom-infra';
import { effectiveInfra, infraRuns } from './vroom-infra-auto';
import { InfraPlan, analyzePlan, itemPose } from './vroom-infra-plan';

const BOX = new BoxGeometry(1, 1, 1);
const CYL = new CylinderGeometry(0.5, 0.5, 1, 16);
const HIT = new SphereGeometry(0.14, 8, 6);
const MARK = new SphereGeometry(0.17, 14, 10);

const COLD = 0x409be6;
const HOT = 0xeb403a;
const DRAIN = 0x9ea3ad;
const GAS = 0xfacc1f;
const RETURN = 0xbf594d;

/** What was drawn: the root group, one group per network (for visibility), and how to free it. */
export interface InfraScene {
	root: Group;
	nets: Group[];
	items: VroomInfraItem[];
	dispose(): void;
}

interface Ctx {
	materials: Material[];
	net: MeshStandardMaterial[];
	hot: MeshStandardMaterial;
	plate: MeshStandardMaterial;
	dark: MeshStandardMaterial;
	chrome: MeshStandardMaterial;
	solid(color: number, metal?: number): MeshStandardMaterial;
}

function makeCtx(): Ctx {
	const materials: Material[] = [];
	const own = <T extends Material>(m: T): T => {
		materials.push(m);
		return m;
	};
	const glow = (color: number) => own(new MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.4, roughness: 0.6 }));
	const cache = new Map<number, MeshStandardMaterial>();
	return {
		materials,
		net: INFRA_NET_COLORS.map(glow),
		hot: glow(INFRA_HOT_COLOR),
		plate: own(new MeshStandardMaterial({ color: 0xf5f5ef, roughness: 0.6 })),
		dark: own(new MeshStandardMaterial({ color: 0x1f1f22, roughness: 0.7 })),
		chrome: own(new MeshStandardMaterial({ color: 0xccd1d9, metalness: 0.8, roughness: 0.3 })),
		solid(color: number, metal = 0) {
			const key = color * 2 + (metal > 0 ? 1 : 0);
			let m = cache.get(key);
			if (!m) {
				m = own(new MeshStandardMaterial({ color, metalness: metal, roughness: metal > 0 ? 0.3 : 0.6 }));
				cache.set(key, m);
			}
			return m;
		},
	};
}

function part(parent: Object3D, geo: BufferGeometry, mat: Material, pos: [number, number, number], scale: [number, number, number], rotX = 0): Mesh {
	const mesh = new Mesh(geo, mat);
	mesh.position.set(...pos);
	mesh.scale.set(...scale);
	mesh.rotation.x = rotX;
	parent.add(mesh);
	return mesh;
}

const box = (parent: Object3D, mat: Material, pos: [number, number, number], size: [number, number, number]) => part(parent, BOX, mat, pos, size);

/** A cylinder along the local z axis (out of the wall): diameter d, length len, starting at z0. */
const cylZ = (parent: Object3D, mat: Material, x: number, y: number, z0: number, d: number, len: number) =>
	part(parent, CYL, mat, [x, y, z0 + len / 2], [d, len, d], Math.PI / 2);

/** A vertical cylinder from y0 to y1. */
const cylY = (parent: Object3D, mat: Material, x: number, z: number, y0: number, y1: number, d: number) =>
	part(parent, CYL, mat, [x, (y0 + y1) / 2, z], [d, y1 - y0, d]);

/** A short pipe that comes out of the wall at height h, sideways by offset, with a chrome ring on its end. */
function wallPipe(g: Object3D, c: Ctx, offset: number, h: number, color: number, d = 0.024, len = 0.07): void {
	cylZ(g, c.solid(color), offset, h, 0, d, len);
	cylZ(g, c.chrome, offset, h, len - 0.008, d * 1.5, 0.008);
}

/** A pipe that goes up the wall from the floor. */
function riserPipe(g: Object3D, c: Ctx, offset: number, top: number, color: number, d: number): void {
	cylY(g, c.solid(color), offset, d * 0.5 + 0.02, 0, top, d);
}

/** A socket, a switch or a data outlet: a white plate on the wall (with a coloured edge), turned into the room. */
function wallFitting(g: Object3D, c: Ctx, it: VroomInfraItem): void {
	const gang = Math.min(Math.max(it.gang || 1, 1), 5);
	const pitch = 0.071;
	const width = 0.08 + (gang - 1) * pitch;
	box(g, c.net[it.net], [0, it.h, 0.003], [width + 0.024, 0.104, 0.006]);
	box(g, c.plate, [0, it.h, 0.01], [width, 0.08, 0.014]);
	for (let k = 0; k < gang; k++) {
		const x = (k - (gang - 1) * 0.5) * pitch;
		if (it.kind === 'socket') {
			cylZ(g, c.plate, x, it.h, 0.017, 0.056, 0.0015);
			cylZ(g, c.dark, x, it.h, 0.0185, 0.036, 0.001);
			for (const s of [-0.009, 0.009]) cylZ(g, c.plate, x + s, it.h, 0.0195, 0.006, 0.001);
		} else if (it.kind === 'switch') {
			box(g, c.plate, [x, it.h, 0.0185], [0.05, 0.058, 0.003]);
			box(g, c.dark, [x, it.h, 0.0205], [0.05, 0.002, 0.001]);
		} else {
			box(g, c.dark, [x, it.h, 0.0182], [0.026, 0.02, 0.002]);
		}
	}
}

/** A panel radiator: a white panel with vertical ribs on its front and pipe stubs at the bottom corners. */
function radiator(g: Object3D, c: Ctx, it: VroomInfraItem): void {
	const width = it.w > 0.1 ? it.w : 1;
	box(g, c.net[2], [0, it.h, 0.012], [width + 0.03, 0.52, 0.01]);
	box(g, c.plate, [0, it.h, 0.05], [width, 0.5, 0.04]);
	const ribs = Math.max(3, Math.round(width / 0.07));
	for (let i = 0; i < ribs; i++) {
		const x = ribs === 1 ? 0 : (i / (ribs - 1) - 0.5) * (width - 0.06);
		box(g, c.plate, [x, it.h, 0.085], [0.035, 0.46, 0.03]);
	}
	for (const e of [-1, 1]) cylY(g, c.dark, e * (width * 0.5 - 0.04), 0.05, it.h - 0.27, it.h - 0.24, 0.025);
}

/** A white box fixed to the wall (a panel, a board), with a coloured label strip and a handle. */
function wallBox(g: Object3D, c: Ctx, it: VroomInfraItem, size: [number, number, number]): void {
	const [w, h, d] = size;
	box(g, c.plate, [0, it.h, d / 2], size);
	box(g, c.net[it.net], [0, it.h + h * 0.38, d + 0.001], [w * 0.8, h * 0.08, 0.003]);
	box(g, c.dark, [w * 0.38, it.h - h * 0.1, d + 0.001], [0.02, h * 0.16, 0.006]);
}

function drawItem(it: VroomInfraItem, plan: InfraPlan | null, c: Ctx, parent: Group): void {
	const { p, n } = itemPose(plan, it);
	const g = new Group();
	g.name = `infra:${it.kind}`;
	g.userData['infraId'] = it.id;
	g.userData['net'] = it.net;
	g.position.set(p.x, 0, -p.z);
	// local +z points out of the wall into the room (plan normal (nx, nz) is (nx, 0, -nz) in Three.js)
	const hasN = Math.hypot(n.x, n.z) > 1e-6;
	g.rotation.y = hasN ? Math.atan2(n.x, -n.z) : 0;

	// an invisible, generous target for picking in 3D
	const hit = new Mesh(HIT, new MeshBasicMaterial({ visible: false }));
	hit.position.set(0, it.h, hasN ? 0.04 : 0);
	hit.userData['proxy'] = true;
	g.add(hit);
	c.materials.push(hit.material as Material);

	switch (it.kind) {
		case 'socket':
		case 'switch':
		case 'lvpoint':
			wallFitting(g, c, it);
			break;
		case 'panel':
			wallBox(g, c, it, [0.45, 0.6, 0.12]);
			break;
		case 'board':
			wallBox(g, c, it, [0.35, 0.4, 0.1]);
			break;
		case 'lamp':
			part(g, CYL, c.plate, [0, it.h, 0], [0.3, 0.02, 0.3]);
			part(g, CYL, c.net[0], [0, it.h - 0.015, 0], [0.2, 0.012, 0.2]);
			break;
		case 'wriser':
			riserPipe(g, c, -0.04, 2.6, COLD, 0.05);
			riserPipe(g, c, 0.04, 2.6, HOT, 0.05);
			break;
		case 'toilet':
			wallPipe(g, c, -0.2, it.h, COLD);
			cylZ(g, c.solid(DRAIN), 0, 0.18, 0, 0.11, 0.08);
			break;
		case 'basin':
		case 'sink':
			wallPipe(g, c, -0.075, it.h, HOT);
			wallPipe(g, c, 0.075, it.h, COLD);
			cylZ(g, c.solid(DRAIN), 0, 0.5, 0, 0.05, 0.07);
			break;
		case 'bath':
			wallPipe(g, c, -0.075, it.h, HOT);
			wallPipe(g, c, 0.075, it.h, COLD);
			break;
		case 'washer':
		case 'dishwasher':
			wallPipe(g, c, -0.1, it.h, COLD);
			cylZ(g, c.solid(DRAIN), 0.1, 0.55, 0, 0.05, 0.07);
			break;
		case 'hriser':
			riserPipe(g, c, -0.035, 2.6, HOT, 0.04);
			riserPipe(g, c, 0.035, 2.6, RETURN, 0.04);
			break;
		case 'radiator':
			radiator(g, c, it);
			break;
		case 'towel':
			wallPipe(g, c, -0.25, it.h, HOT);
			wallPipe(g, c, 0.25, it.h, HOT);
			for (const x of [-0.25, 0.25]) cylY(g, c.chrome, x, 0.07, it.h - 0.4, it.h + 0.4, 0.03);
			for (const dy of [-0.3, 0, 0.3]) part(g, CYL, c.chrome, [0, it.h + dy, 0.07], [0.025, 0.5, 0.025]).rotation.z = Math.PI / 2;
			break;
		case 'vent':
			cylZ(g, c.net[2], 0, it.h, 0.001, 0.23, 0.006);
			cylZ(g, c.plate, 0, it.h, 0.006, 0.18, 0.012);
			cylZ(g, c.dark, 0, it.h, 0.018, 0.12, 0.004);
			break;
		case 'cooker':
			wallPipe(g, c, 0, it.h, GAS, 0.022, 0.09);
			box(g, c.solid(GAS), [0, it.h, 0.045], [0.06, 0.02, 0.02]);
			break;
		case 'gasriser':
			riserPipe(g, c, 0, 2.2, GAS, 0.045);
			box(g, c.solid(0xd9d9cc), [0, it.h, 0.14], [0.25, 0.3, 0.16]);
			break;
		case 'valve':
			break; // the supply valves over the windows are not shown
		default:
			part(g, MARK, c.net[it.net], [0, it.h, 0], [0.4, 0.4, 0.4]);
	}
	parent.add(g);
}

/** The cables and pipes: a thin box per segment (twice the thickness, so they read from the overview distance). */
function drawRuns(plan: InfraPlan, items: VroomInfraItem[], c: Ctx, nets: Group[]): void {
	for (const run of infraRuns(plan, items)) {
		const mat = run.hot ? c.hot : c.net[run.net];
		const t = run.thickness * 2;
		for (let i = 0; i + 1 < run.pts.length; i++) {
			const a = new Vector3(run.pts[i].x, run.pts[i].y, -run.pts[i].z);
			const b = new Vector3(run.pts[i + 1].x, run.pts[i + 1].y, -run.pts[i + 1].z);
			const len = a.distanceTo(b);
			if (len < 1e-3) continue;
			const mesh = new Mesh(BOX, mat);
			mesh.position.copy(a).add(b).multiplyScalar(0.5);
			mesh.scale.set(t, t, len + t);
			mesh.lookAt(b);
			mesh.userData['run'] = true;
			nets[run.net].add(mesh);
		}
	}
}

/** Draws the networks of a floor (the pieces its mode shows, and their lines). */
export function buildInfraScene(project: VroomProject, withRuns = true): InfraScene {
	const c = makeCtx();
	const items = effectiveInfra(project);
	const plan = analyzePlan(project);
	const root = new Group();
	const nets = INFRA_NET_COLORS.map((_, i) => {
		const group = new Group();
		group.name = `network:${i}`;
		root.add(group);
		return group;
	});

	for (const it of items) drawItem(it, plan, c, nets[it.net] ?? nets[0]);
	if (plan && withRuns) drawRuns(plan, items, c, nets);

	return {
		root,
		nets,
		items,
		dispose: () => {
			for (const m of c.materials) m.dispose();
		},
	};
}

/** Rings round the chosen piece (purple) and the pieces that break a rule (red); drawn over everything. */
export function buildInfraMarks(project: VroomProject, items: VroomInfraItem[], selected: number | null, warned: number[]): { group: Group; dispose(): void } {
	const plan = analyzePlan(project);
	const group = new Group();
	const picked = new MeshBasicMaterial({ color: 0x9466f5, wireframe: true, depthTest: false, transparent: true });
	const bad = new MeshBasicMaterial({ color: 0xff3b3b, wireframe: true, depthTest: false, transparent: true });
	const warnedSet = new Set(warned);
	for (const it of items) {
		const isSelected = it.id === selected;
		if (!isSelected && !warnedSet.has(it.id)) continue;
		const { p } = itemPose(plan, it);
		const mesh = new Mesh(MARK, isSelected ? picked : bad);
		mesh.position.set(p.x, it.h, -p.z);
		mesh.scale.setScalar(isSelected ? 1 : 0.8);
		mesh.renderOrder = 10;
		mesh.userData['infraId'] = it.id;
		mesh.userData['net'] = it.net;
		group.add(mesh);
	}
	return {
		group,
		dispose: () => {
			picked.dispose();
			bad.dispose();
		},
	};
}

/** The id of the piece a mesh belongs to (walks up to the piece's group), or null. */
export function infraIdOf(object: Object3D): number | null {
	for (let o: Object3D | null = object; o; o = o.parent) {
		const id = o.userData['infraId'];
		if (typeof id === 'number') return id;
	}
	return null;
}
