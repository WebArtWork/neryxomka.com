/**
 * Draws a VRoom apartment with Three.js, the way the Unity app draws it: walls as boxes around their openings,
 * wooden door leaves and window frames, glass panes, a floor inside a closed contour, room names, the pieces
 * of the utility networks and the Assetra furniture (GLB, loaded through @wawjs/3d-threejs-assets).
 *
 * Plan space (Unity, left-handed) maps to the Three.js space as (x, y, z) -> (x, y, -z); that mirror also
 * flips the winding of every quad. Framework-agnostic: the Angular component only creates and disposes it.
 */
import {
	AmbientLight,
	Box3,
	BoxGeometry,
	BufferGeometry,
	Color,
	DirectionalLight,
	DoubleSide,
	Float32BufferAttribute,
	Fog,
	Group,
	HemisphereLight,
	MOUSE,
	Material,
	Mesh,
	MeshBasicMaterial,
	MeshStandardMaterial,
	Object3D,
	OrthographicCamera,
	PerspectiveCamera,
	PlaneGeometry,
	Raycaster,
	Scene,
	ShapeUtils,
	TOUCH,
	Vector2,
	Vector3,
	WebGLRenderer,
} from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { CSS2DObject, CSS2DRenderer } from 'three/examples/jsm/renderers/CSS2DRenderer.js';
import { AssetLoader, type AssetHandle } from '@wawjs/3d-threejs-assets';
import type { AssetDefinition } from '@wawjs/3d-threejs-assets';
import {
	DOOR_OPEN_ANGLE,
	QuadList,
	Vec2,
	addBox,
	buildApartmentGeometry,
	doorHinge,
	doorLeafDir,
	planBounds,
} from './vroom-geometry';
import { VroomBuilding, VroomPiece, VroomProject, floorElevation } from './vroom.interface';
import { VroomFinishView } from './vroom-finish-render';
import type { FinishSelection } from './vroom-finish-surfaces';
import { INFRA_NET_COLORS } from './vroom-infra';
import { InfraScene, buildInfraMarks, buildInfraScene, infraIdOf } from './vroom-infra-draw';
import { Obstacle, WALK_EYE_DEFAULT, WALK_SPEED, walkHeading, walkObstacles, walkStart, walkStep } from './vroom-walk';

export type VroomView = '3d' | 'plan';

interface WalkState {
	pos: Vec2;
	yaw: number;
	pitch: number;
	eye: number;
	obstacles: Obstacle[];
	keys: Set<string>;
	last: number;
	stop: () => void;
}

/** Which floors of the building stand in the 3D view: all, the active floor and those below it, or only the active one. */
export type VroomFloorVisibility = 'all' | 'upto' | 'only';

/** The furniture of one floor: its group, the models acquired for it and what was built last. */
interface FurnitureSet {
	group: Group;
	handles: AssetHandle[];
	key: string;
	run: number;
}

/** A model loaded for its size (and as the ghost of the piece being placed): its handle stays until dispose. */
interface FurnitureProbe {
	handle: AssetHandle;
	/** footprint and height of the model */
	box: { w: number; d: number; h: number };
}

/** A rectangle drawn on the floor around a piece (the editor's cursor, hover, selection). */
export interface VroomFurnitureFrame {
	x: number;
	y: number;
	z: number;
	angle: number;
	w: number;
	d: number;
	/** 0xRRGGBB */
	color: number;
}

/** A floor that is not being edited: drawn once, as it is. */
interface StaticFloor {
	group: Group;
	apartment: Group;
	furniture: FurnitureSet;
	key: string;
}

export interface VroomRendererOptions {
	dark?: boolean;
	showInfra?: boolean;
}

const COLORS = {
	exterior: 0xf7f0e0,
	interior: 0xede3d1,
	wood: 0x8c613d,
	glass: 0xa6d1f7,
	floor: 0xe6c291,
	darkSky: 0x0b0d1f,
	darkGround: 0x131733,
	lightSky: 0xd6d6f0,
	lightGround: 0xb8bde3,
};

/** One colour per network: electrical, water, heating and ventilation, gas, low voltage. */
export const NETWORK_COLORS = INFRA_NET_COLORS;

const deg = Math.PI / 180;

/** A stable asset id for a model URL (3d-asset-schema ids are lowercase paths). */
export function assetIdForUrl(url: string): string {
	let hash = 5381;
	for (let i = 0; i < url.length; i++) hash = ((hash << 5) + hash + url.charCodeAt(i)) >>> 0;
	return `assetra/${hash.toString(36)}`;
}

export class VroomRenderer {
	readonly scene = new Scene();
	readonly renderer: WebGLRenderer;

	private readonly _labels = new CSS2DRenderer();
	private readonly _perspective = new PerspectiveCamera(50, 1, 0.05, 500);
	private readonly _ortho = new OrthographicCamera(-10, 10, 10, -10, 0.1, 500);
	private readonly _controls: OrbitControls;
	private readonly _resize: ResizeObserver;
	private readonly _ground: Mesh<PlaneGeometry, MeshStandardMaterial>;
	/** the floor being edited: walls, furniture and networks, standing at the floor's elevation */
	private readonly _apartment = new Group();
	private readonly _furniture = new Group();
	private readonly _infra = new Group();
	/** the other floors of the building, drawn as they are */
	private readonly _others = new Group();
	private readonly _otherFloors = new Map<number, StaticFloor>();
	private readonly _loader = new AssetLoader();
	private readonly _active: FurnitureSet = { group: this._furniture, handles: [], key: '', run: 0 };
	private readonly _materials: Material[] = [];
	/** finishes (coverings of the floors, walls and ceilings) and the highlight of the selected room or wall */
	private readonly _finish = new VroomFinishView(() => this.renderer.capabilities.getMaxAnisotropy());
	private readonly _finishSel = new Group();
	private _finishSelection: FinishSelection | null = null;
	/** furniture editing: the piece on the cursor, the frames on the floor, models kept for their sizes */
	private readonly _ghost = new Group();
	private readonly _ghostHolder = new Group();
	private readonly _frames = new Group();
	private readonly _probes = new Map<string, FurnitureProbe>();
	private readonly _frameMaterials = new Map<number, MeshBasicMaterial>();
	private readonly _frameGeometry = new BoxGeometry(1, 1, 1);
	private _ghostWant: VroomPiece | null = null;
	private _ghostUrl = '';
	private _hiddenPiece: number | null = null;

	private _view: VroomView = '3d';
	private _project: VroomProject | null = null;
	private _building: VroomBuilding | null = null;
	private _activeFloor = 0;
	private _activeY = 0;
	private _floorVisibility: VroomFloorVisibility = 'all';
	private _disposed = false;
	/** first-person walking through the active floor (null when the normal camera is on) */
	private _walk: WalkState | null = null;
	private _viewKey = '';
	private readonly _viewListeners = new Set<() => void>();

	constructor(
		private readonly _host: HTMLElement,
		options: VroomRendererOptions = {},
	) {
		this.renderer = new WebGLRenderer({ antialias: true });
		this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
		this.renderer.domElement.style.display = 'block';
		this._host.appendChild(this.renderer.domElement);

		this._labels.domElement.style.position = 'absolute';
		this._labels.domElement.style.inset = '0';
		this._labels.domElement.style.pointerEvents = 'none';
		this._host.appendChild(this._labels.domElement);

		this.scene.add(new HemisphereLight(0xffffff, 0x8088aa, 1.6));
		this.scene.add(new AmbientLight(0xffffff, 0.35));
		const sun = new DirectionalLight(0xffffff, 1.4);
		sun.position.set(8, 16, 6);
		this.scene.add(sun);

		this._ground = new Mesh(new PlaneGeometry(600, 600), new MeshStandardMaterial({ roughness: 0.95 }));
		this._ground.rotation.x = -Math.PI / 2;
		this._ground.position.y = -0.02;
		this.scene.add(this._ground, this._apartment, this._furniture, this._infra, this._others, this._ghost, this._frames);

		this._ortho.position.set(0, 60, 0);
		this._ortho.up.set(0, 0, -1);
		this._ortho.lookAt(0, 0, 0);
		this._perspective.position.set(8, 10, 12);

		this._controls = new OrbitControls(this._perspective, this.renderer.domElement);
		this._controls.enableDamping = true;
		this._controls.maxPolarAngle = Math.PI * 0.49;

		this.setDark(options.dark ?? true);
		this._infra.visible = options.showInfra ?? false;

		this._resize = new ResizeObserver(() => this._fitSize());
		this._resize.observe(this._host);
		this._fitSize();
		this.renderer.setAnimationLoop(() => this._frame());
	}

	// ------------------------------------------------------------------ public

	setDark(dark: boolean): void {
		const sky = dark ? COLORS.darkSky : COLORS.lightSky;
		this.scene.background = new Color(sky);
		this.scene.fog = new Fog(sky, 45, 140);
		this._ground.material.color.set(dark ? COLORS.darkGround : COLORS.lightGround);
	}

	setShowInfra(show: boolean): void {
		this._infra.visible = show;
	}

	/** Shows or hides the room names drawn by the renderer (an edit overlay may draw its own). */
	setShowLabels(show: boolean): void {
		this._labels.domElement.style.display = show ? '' : 'none';
	}

	/** Calls back whenever the camera or the canvas size changed (to redraw overlays). */
	onViewChange(callback: () => void): () => void {
		this._viewListeners.add(callback);
		return () => this._viewListeners.delete(callback);
	}

	/** Pixels per metre on the ground near a plan point (for pick distances). */
	pixelsPerMetre(p: Vec2): number {
		const a = this.screenOf(p);
		const b = this.screenOf({ x: p.x + 1, z: p.z });
		return Math.max(1e-6, Math.hypot(b.x - a.x, b.y - a.y));
	}

	setView(view: VroomView): void {
		this._view = view;
		this._controls.object = view === 'plan' ? this._ortho : this._perspective;
		this._controls.enableRotate = view === '3d';
		// in the plan a left drag pans (an edit overlay takes the clicks it needs first)
		this._controls.mouseButtons =
			view === 'plan'
				? { LEFT: MOUSE.PAN, MIDDLE: MOUSE.DOLLY, RIGHT: MOUSE.PAN }
				: { LEFT: MOUSE.ROTATE, MIDDLE: MOUSE.DOLLY, RIGHT: MOUSE.PAN };
		this._controls.touches =
			view === 'plan' ? { ONE: TOUCH.PAN, TWO: TOUCH.DOLLY_PAN } : { ONE: TOUCH.ROTATE, TWO: TOUCH.DOLLY_PAN };
		this._controls.screenSpacePanning = true;
		this._applyFloorVisibility();
		this._fitSize();
		this.frame();
	}

	get view(): VroomView {
		return this._view;
	}

	get camera(): PerspectiveCamera | OrthographicCamera {
		return this._view === 'plan' ? this._ortho : this._perspective;
	}

	get domElement(): HTMLCanvasElement {
		return this.renderer.domElement;
	}

	/** Draws a single floor on its own; `fit` frames the camera around it. */
	setProject(project: VroomProject, fit = false): void {
		this.setBuilding({ name: project.name, floors: [project] }, 0, fit);
	}

	/**
	 * Draws a building: the active floor (the one the edit tools work on) and the others stacked at their
	 * elevations. `fit` frames the camera around the active floor.
	 */
	setBuilding(building: VroomBuilding, active: number, fit = false): void {
		if (this._disposed) return;
		const index = Math.min(Math.max(active, 0), building.floors.length - 1);
		const project = building.floors[index];
		this._building = building;
		this._activeFloor = index;
		this._project = project;
		this._activeY = floorElevation(building, index);
		for (const group of [this._apartment, this._furniture, this._infra, this._ghost, this._frames]) {
			group.position.y = this._activeY;
		}
		this._buildApartment(project, this._apartment);
		this._buildInfra(project);
		if (fit) {
			// another project or floor: its pieces must not be picked through the models of the last one
			this._active.run++;
			this._active.key = '';
			this._releaseFurniture(this._active);
		}
		void this._buildFurniture(project.furniture, this._active);
		this._buildOthers(building, index);
		this._rebuildFinishSelection();
		this._applyFloorVisibility();
		if (this._walk) {
			this._walk.obstacles = walkObstacles(project);
			this._applyWalk();
		}
		if (fit) this.frame();
	}

	/**
	 * Shows or hides the ceilings of the finishes (hidden by default: they would hide the rooms from above).
	 * `ghost` draws them see-through, so they can be seen and chosen from above.
	 */
	setShowCeiling(show: boolean, ghost = false): void {
		if (this._disposed) return;
		if (this._finish.showCeiling === show && this._finish.ghostCeiling === ghost) return;
		this._finish.showCeiling = show;
		this._finish.ghostCeiling = ghost;
		if (this._building) this.setBuilding(this._building, this._activeFloor, false);
	}

	/** Highlights the selected room or wall of the finish editor (null clears it). */
	setFinishSelection(selection: FinishSelection | null): void {
		if (this._disposed) return;
		this._finishSelection = selection;
		this._rebuildFinishSelection();
	}

	/** The wall face under a pointer position in the 3D view: a point on it and the plan direction out of it, or null. */
	pickWallAt(clientX: number, clientY: number): { point: Vec2; normal: Vec2 } | null {
		if (this._view !== '3d') return null;
		const rect = this.domElement.getBoundingClientRect();
		const ndc = new Vector2(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
		const raycaster = new Raycaster();
		raycaster.setFromCamera(ndc, this.camera);
		for (const hit of raycaster.intersectObject(this._apartment, true)) {
			const name = hit.object.name;
			if (name !== 'ExteriorWalls' && name !== 'InteriorWalls' && name !== 'FinishWalls') continue;
			if (!hit.face || Math.abs(hit.face.normal.y) > 0.3) continue; // the top of a wall
			let normal = { x: hit.face.normal.x, z: -hit.face.normal.z };
			const len = Math.hypot(normal.x, normal.z);
			if (len < 0.5) continue;
			normal = { x: normal.x / len, z: normal.z / len };
			if (normal.x * raycaster.ray.direction.x - normal.z * raycaster.ray.direction.z > 0) normal = { x: -normal.x, z: -normal.z };
			return { point: { x: hit.point.x, z: -hit.point.z }, normal };
		}
		return null;
	}

	private _rebuildFinishSelection(): void {
		this._clearFinishSelection();
		const project = this._project;
		if (!project || !this._finishSelection) return;
		const mesh = this._finish.highlight(project, this._finishSelection);
		if (!mesh) return;
		this._finishSel.position.y = this._activeY;
		this._finishSel.add(mesh);
		if (!this._finishSel.parent) this.scene.add(this._finishSel);
	}

	private _clearFinishSelection(): void {
		for (const child of this._finishSel.children) if (child instanceof Mesh) child.geometry.dispose();
		this._finishSel.clear();
	}

	setFloorVisibility(mode: VroomFloorVisibility): void {
		this._floorVisibility = mode;
		this._applyFloorVisibility();
	}

	/** The height of the active floor's ground above the ground floor, metres. */
	get activeElevation(): number {
		return this._activeY;
	}

	/** Frames the camera around the apartment. */
	frame(): void {
		const bounds = this._project ? planBounds(this._project) : null;
		const min = bounds?.min ?? { x: -3, z: -3 };
		const max = bounds?.max ?? { x: 3, z: 3 };
		const center = new Vector3((min.x + max.x) / 2, this._activeY, -(min.z + max.z) / 2);
		const size = Math.max(max.x - min.x, max.z - min.z, 4);

		this._controls.target.copy(center);

		if (this._view === 'plan') {
			this._ortho.position.set(center.x, this._activeY + 60, center.z);
			this._ortho.zoom = 1;
			this._setOrthoExtent(size * 0.65);
		} else {
			const distance = size * 1.35 + 2;
			const pitch = 55 * deg;
			this._perspective.position.set(
				center.x,
				center.y + Math.sin(pitch) * distance,
				center.z + Math.cos(pitch) * distance,
			);
		}

		this._controls.update();
	}

	/** The ground point under a pointer position (client pixels), in plan space, or null. */
	planPointAt(clientX: number, clientY: number, height = 0): Vec2 | null {
		const rect = this.domElement.getBoundingClientRect();
		const ndc = new Vector2(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
		const origin = new Vector3();
		const direction = new Vector3();
		const camera = this.camera;

		if (camera instanceof OrthographicCamera) {
			origin.set(ndc.x, ndc.y, -1).unproject(camera);
			direction.set(0, 0, -1).transformDirection(camera.matrixWorld);
		} else {
			origin.setFromMatrixPosition(camera.matrixWorld);
			direction.set(ndc.x, ndc.y, 0.5).unproject(camera).sub(origin).normalize();
		}

		if (Math.abs(direction.y) < 1e-6) return null;
		// `height` lifts the plane above the active floor's ground (a hung piece is pointed at where it hangs)
		const t = (this._activeY + height - origin.y) / direction.y;
		if (t < 0) return null;
		const hit = origin.add(direction.multiplyScalar(t));
		return { x: hit.x, z: -hit.z };
	}

	/** Screen pixels (relative to the canvas) of a plan point at height y. */
	screenOf(p: Vec2, y = 0): { x: number; y: number; z: number } {
		const v = new Vector3(p.x, y + this._activeY, -p.z).project(this.camera);
		const rect = this.domElement.getBoundingClientRect();
		// z is the depth: above 1 the point is behind the camera
		return { x: ((v.x + 1) / 2) * rect.width, y: ((1 - v.y) / 2) * rect.height, z: v.z };
	}

	dispose(): void {
		this.stopWalk();
		this._disposed = true;
		this._viewListeners.clear();
		this.renderer.setAnimationLoop(null);
		this._resize.disconnect();
		this._controls.dispose();
		this._clearGroup(this._apartment);
		this._clearFinishSelection();
		this._finish.dispose();
		this._clearInfra();
		this._releaseFurniture(this._active);
		this._ghost.clear();
		for (const probe of this._probes.values()) this._loader.release(probe.handle);
		this._probes.clear();
		this._frames.clear();
		this._frameGeometry.dispose();
		for (const material of this._frameMaterials.values()) material.dispose();
		for (const floor of this._otherFloors.values()) this._disposeStatic(floor);
		this._otherFloors.clear();
		this._loader.dispose();
		this._ground.geometry.dispose();
		this._ground.material.dispose();
		this.renderer.dispose();
		this.renderer.domElement.remove();
		this._labels.domElement.remove();
	}

	// ------------------------------------------------------------------ frame and size

	private _frame(): void {
		if (this._walk) this._tickWalk();
		else this._controls.update();
		this.renderer.render(this.scene, this.camera);
		this._labels.render(this.scene, this.camera);

		const cam = this.camera;
		const key = `${cam.matrixWorld.elements.join(',')}|${cam.projectionMatrix.elements.join(',')}|${this._host.clientWidth}x${this._host.clientHeight}`;
		if (key !== this._viewKey) {
			this._viewKey = key;
			for (const listener of this._viewListeners) listener();
		}
	}

	private _fitSize(): void {
		const width = Math.max(1, this._host.clientWidth);
		const height = Math.max(1, this._host.clientHeight);
		this.renderer.setSize(width, height);
		this._labels.setSize(width, height);
		this._perspective.aspect = width / height;
		this._perspective.updateProjectionMatrix();
		const half = (this._ortho.top - this._ortho.bottom) / 2 || 10;
		this._setOrthoExtent(half);
	}

	private _setOrthoExtent(half: number): void {
		const aspect = Math.max(1, this._host.clientWidth) / Math.max(1, this._host.clientHeight);
		this._ortho.top = half;
		this._ortho.bottom = -half;
		this._ortho.left = -half * aspect;
		this._ortho.right = half * aspect;
		this._ortho.updateProjectionMatrix();
	}

	// ------------------------------------------------------------------ apartment

	private _material(color: number, extra: Partial<MeshStandardMaterial> = {}): MeshStandardMaterial {
		const material = new MeshStandardMaterial({ color, side: DoubleSide, roughness: 0.85, ...extra });
		this._materials.push(material);
		return material;
	}

	/** Quads of the plan as a Three.js mesh (z mirrored, winding reversed, flat normals). */
	private _mesh(list: QuadList, name: string, color: number, extra?: Partial<MeshStandardMaterial>): Mesh | null {
		if (list.empty) return null;
		const positions: number[] = [];
		const push = (p: { x: number; y: number; z: number }) => positions.push(p.x, p.y, -p.z);

		for (const [a, b, c, d] of list.quads) {
			push(a); push(c); push(b);
			push(a); push(d); push(c);
		}

		const geometry = new BufferGeometry();
		geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
		geometry.computeVertexNormals();
		const mesh = new Mesh(geometry, this._material(color, extra));
		mesh.name = name;
		return mesh;
	}

	private _buildApartment(project: VroomProject, target: Group): void {
		this._clearGroup(target);
		const geometry = buildApartmentGeometry(project);

		// door leaves stand open or closed as saved (they turn in the walk later)
		for (const door of geometry.doors) {
			const hinge = doorHinge(door);
			const leaf = doorLeafDir(door.op, door.dir, door.op.closed ? 0 : DOOR_OPEN_ANGLE);
			addBox(geometry.wood, hinge, leaf, 0, door.hi - door.lo - 0.03, 0.02, 0, door.height);
		}

		const meshes = [
			this._mesh(geometry.exterior, 'ExteriorWalls', COLORS.exterior),
			this._mesh(geometry.interior, 'InteriorWalls', COLORS.interior),
			this._mesh(geometry.wood, 'DoorsAndFrames', COLORS.wood),
			this._mesh(geometry.glass, 'WindowGlass', COLORS.glass, { transparent: true, opacity: 0.28, roughness: 0.1 }),
		];

		for (const mesh of meshes) if (mesh) target.add(mesh);

		if (geometry.floor.length >= 3) {
			const contour = geometry.floor.map((p) => new Vector2(p.x, p.z));
			const triangles = ShapeUtils.triangulateShape(contour, []);
			const positions: number[] = [];
			for (const tri of triangles) {
				for (const index of tri) positions.push(contour[index].x, 0.01, -contour[index].y);
			}
			const floor = new BufferGeometry();
			floor.setAttribute('position', new Float32BufferAttribute(positions, 3));
			floor.computeVertexNormals();
			const mesh = new Mesh(floor, this._material(COLORS.floor, { roughness: 0.7 }));
			mesh.name = 'Floor';
			target.add(mesh);
		}

		this._finish.build(project, target);

		for (const room of project.rooms) {
			if (!room.name) continue;
			const element = document.createElement('div');
			element.textContent = room.name;
			element.className = 'vroom-room-label';
			const label = new CSS2DObject(element);
			label.position.set(room.x, 0.05, -room.z);
			target.add(label);
		}
	}

	/** Empties a group built by _buildApartment (geometry, labels; the shared materials are kept per group). */
	private _clearGroup(target: Group): void {
		target.traverse((node) => {
			if (node instanceof Mesh) {
				node.geometry.dispose();
				const material = node.material as Material;
				if (this._materials.includes(material)) {
					material.dispose();
					this._materials.splice(this._materials.indexOf(material), 1);
				}
			}
			if (node instanceof CSS2DObject) node.element.remove();
		});
		target.clear();
	}

	// ------------------------------------------------------------------ networks

	private _infraScene: InfraScene | null = null;
	private _infraMarks: { group: Group; dispose(): void } | null = null;
	private _infraProject: VroomProject | null = null;
	private _infraNets = [true, true, true, true, true];
	private _infraRuns = true;
	private _infraSelected: number | null = null;
	private _infraWarned: number[] = [];

	/** Shows or hides each network (electrical, water, heating and ventilation, gas, low voltage). */
	setInfraNetworks(visible: boolean[]): void {
		this._infraNets = [0, 1, 2, 3, 4].map((i) => visible[i] ?? true);
		this._applyInfraNets();
	}

	/** Shows or hides the cables and pipes (the pieces stay). */
	setInfraRuns(show: boolean): void {
		this._infraRuns = show;
		this._applyInfraNets();
	}

	/** Rings round the chosen piece and the pieces that break a rule. */
	setInfraSelection(selected: number | null, warned: number[] = []): void {
		this._infraSelected = selected;
		this._infraWarned = warned;
		this._buildInfraMarks();
	}

	/** The id of the network piece under a pointer position (client pixels), or null. */
	pickInfra(clientX: number, clientY: number): number | null {
		const scene = this._infraScene;
		if (!scene || !this._infra.visible) return null;
		const rect = this.domElement.getBoundingClientRect();
		const ndc = new Vector2(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
		const ray = new Raycaster();
		ray.setFromCamera(ndc, this.camera);
		this._infra.updateMatrixWorld(true);
		for (const hit of ray.intersectObjects(scene.nets.filter((group) => group.visible), true)) {
			const id = infraIdOf(hit.object);
			if (id !== null) return id;
		}
		return null;
	}

	private _applyInfraNets(): void {
		this._infraScene?.nets.forEach((group, net) => {
			group.visible = this._infraNets[net];
			for (const child of group.children) if (child.userData['run']) child.visible = this._infraRuns;
		});
		this._infraMarks?.group.children.forEach((mark) => (mark.visible = this._infraNets[mark.userData['net'] as number] ?? true));
	}

	private _buildInfra(project: VroomProject): void {
		this._clearInfra();
		this._infraProject = project;
		const scene = buildInfraScene(project);
		this._infraScene = scene;
		this._infra.add(scene.root);
		this._buildInfraMarks();
		this._applyInfraNets();
	}

	private _buildInfraMarks(): void {
		if (this._infraMarks) {
			this._infra.remove(this._infraMarks.group);
			this._infraMarks.dispose();
			this._infraMarks = null;
		}
		const scene = this._infraScene;
		const project = this._infraProject;
		if (!scene || !project || (this._infraSelected === null && !this._infraWarned.length)) return;
		this._infraMarks = buildInfraMarks(project, scene.items, this._infraSelected, this._infraWarned);
		this._infra.add(this._infraMarks.group);
		this._applyInfraNets();
	}

	private _clearInfra(): void {
		if (this._infraMarks) {
			this._infraMarks.dispose();
			this._infraMarks = null;
		}
		this._infraScene?.dispose();
		this._infraScene = null;
		this._infra.clear();
	}

	// ------------------------------------------------------------------ furniture

	private async _buildFurniture(pieces: VroomPiece[], set: FurnitureSet): Promise<void> {
		const key = JSON.stringify(pieces);
		if (key === set.key) return;
		set.key = key;
		const run = ++set.run;

		const assets: AssetDefinition[] = [];
		const seen = new Set<string>();
		for (const piece of pieces) {
			const id = assetIdForUrl(piece.url);
			// models already in the library stay as they are: replacing them would unload placed copies
			if (seen.has(id) || this._loader.library.has(id) || !piece.url.startsWith('https://')) continue;
			seen.add(id);
			assets.push({
				id,
				name: piece.title,
				kind: 'model',
				source: { uri: piece.url, format: 'glb' },
				placeholder: { shape: 'box', color: { r: 0.62, g: 0.55, b: 0.85 } },
			});
		}
		if (assets.length) {
			this._loader.library.add(
				{ schemaVersion: '1.0.0', libraryId: `vroom-furniture-${run}`, units: 'meters', assets },
				undefined,
			);
		}

		const placed = await Promise.all(
			pieces.map(async (piece) => {
				const id = assetIdForUrl(piece.url);
				const result = await this._loader.acquire(id);
				return { piece, handle: result.status === 'loaded' ? result.handle : this._loader.acquirePlaceholder(id) };
			}),
		);

		if (this._disposed || run !== set.run) {
			for (const { handle } of placed) this._loader.release(handle);
			return;
		}

		this._releaseFurniture(set);
		placed.forEach(({ piece, handle }, index) => {
			set.handles.push(handle);
			const holder = this._placePiece(piece, handle.object);
			holder.userData['piece'] = index; // for picking and hiding by the furniture editor
			set.group.add(holder);
		});
		if (set === this._active) this._applyHidden();
	}

	/** The model stands on the floor with its middle at the piece's origin, as in the Unity app. */
	private _placePiece(piece: VroomPiece, model: Object3D): Object3D {
		const holder = new Group();
		holder.name = piece.title;
		holder.add(model);
		const box = new Box3().setFromObject(model);
		if (!box.isEmpty()) {
			const center = box.getCenter(new Vector3());
			model.position.sub(new Vector3(center.x, box.min.y, center.z));
		}
		holder.position.set(piece.x, piece.y, -piece.z);
		holder.rotation.y = (180 - piece.angle) * deg;
		return holder;
	}

	private _releaseFurniture(set: FurnitureSet): void {
		for (const handle of set.handles) this._loader.release(handle);
		set.handles.length = 0;
		set.group.clear();
	}

	// ------------------------------------------------------------------ furniture editing hooks

	/** Adds the model to the library when it is not there yet. */
	private _registerModel(url: string, title: string): string {
		const id = assetIdForUrl(url);
		if (!this._loader.library.has(id) && url.startsWith('https://')) {
			this._loader.library.add(
				{
					schemaVersion: '1.0.0',
					libraryId: `vroom-model-${id}`,
					units: 'meters',
					assets: [
						{
							id,
							name: title,
							kind: 'model',
							source: { uri: url, format: 'glb' },
							placeholder: { shape: 'box', color: { r: 0.62, g: 0.55, b: 0.85 } },
						},
					],
				},
				undefined,
			);
		}
		return id;
	}

	/**
	 * Loads a model (once) and answers its size: the footprint and height of its bounding box. The loaded model is
	 * kept for the ghost of the piece being placed. Null when the model cannot be loaded.
	 */
	async modelBox(url: string, title: string): Promise<{ w: number; d: number; h: number } | null> {
		const id = this._registerModel(url, title);
		const known = this._probes.get(id);
		if (known) return known.box;

		const result = await this._loader.acquire(id);
		if (this._disposed) {
			if (result.status === 'loaded') this._loader.release(result.handle);
			return null;
		}
		if (result.status !== 'loaded') return null;
		const raced = this._probes.get(id);
		if (raced) {
			this._loader.release(result.handle);
			return raced.box;
		}

		const bounds = new Box3().setFromObject(result.handle.object);
		if (bounds.isEmpty()) {
			this._loader.release(result.handle);
			return null;
		}
		const size = bounds.getSize(new Vector3());
		const center = bounds.getCenter(new Vector3());
		const probe: FurnitureProbe = {
			handle: result.handle,
			box: { w: size.x, d: size.z, h: size.y },
		};
		// the model stands on the floor with its middle at the origin, as _placePiece does for placed pieces
		result.handle.object.position.add(new Vector3(-center.x, -bounds.min.y, -center.z));
		this._probes.set(id, probe);
		this._applyGhost();
		return probe.box;
	}

	/** Shows the piece being placed or carried (null hides it). It stands at the active floor's elevation. */
	setFurnitureGhost(piece: VroomPiece | null): void {
		this._ghostWant = piece;
		if (piece) void this.modelBox(piece.url, piece.title);
		this._applyGhost();
	}

	private _applyGhost(): void {
		const piece = this._ghostWant;
		const probe = piece ? this._probes.get(assetIdForUrl(piece.url)) : undefined;
		if (!piece || !probe) {
			this._ghost.visible = false;
			return;
		}
		if (this._ghostHolder.parent !== this._ghost) this._ghost.add(this._ghostHolder);
		if (this._ghostUrl !== piece.url) {
			this._ghostHolder.clear();
			this._ghostHolder.add(probe.handle.object);
			this._ghostUrl = piece.url;
		}
		this._ghost.visible = true;
		this._ghostHolder.position.set(piece.x, piece.y, -piece.z);
		this._ghostHolder.rotation.y = (180 - piece.angle) * deg;
	}

	/** Draws rectangles on the floor (the cursor, hover and selection of the furniture editor). */
	setFurnitureFrames(frames: VroomFurnitureFrame[]): void {
		this._frames.clear();
		const margin = 0.04;
		const width = 0.06;
		for (const frame of frames) {
			let material = this._frameMaterials.get(frame.color);
			if (!material) {
				material = new MeshBasicMaterial({ color: frame.color, transparent: true, opacity: 0.9, depthTest: false });
				this._frameMaterials.set(frame.color, material);
			}
			const group = new Group();
			group.position.set(frame.x, frame.y + 0.04, -frame.z);
			group.rotation.y = (180 - frame.angle) * deg;
			const hw = frame.w / 2 + margin;
			const hd = frame.d / 2 + margin;
			const bar = (x: number, z: number, sx: number, sz: number): void => {
				const mesh = new Mesh(this._frameGeometry, material);
				mesh.position.set(x, 0, z);
				mesh.scale.set(sx, 0.03, sz);
				mesh.renderOrder = 10;
				group.add(mesh);
			};
			bar(0, -hd, hw * 2 + width, width);
			bar(0, hd, hw * 2 + width, width);
			bar(-hw, 0, width, hd * 2 + width);
			bar(hw, 0, width, hd * 2 + width);
			this._frames.add(group);
		}
	}

	/** Hides one placed piece of the active floor (it is being carried); null shows all. */
	setHiddenFurniture(index: number | null): void {
		this._hiddenPiece = index;
		this._applyHidden();
	}

	private _applyHidden(): void {
		for (const holder of this._furniture.children) {
			holder.visible = holder.userData['piece'] !== this._hiddenPiece;
		}
	}

	/**
	 * The placed piece of the active floor under a pointer position (client pixels): its index in the project's
	 * furniture, or null. In the 3D view a piece behind a wall is not picked (the plan looks down through the walls).
	 */
	pickPiece(clientX: number, clientY: number): number | null {
		if (!this._furniture.children.length) return null;
		const rect = this.domElement.getBoundingClientRect();
		const ndc = new Vector2(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
		const raycaster = new Raycaster();
		raycaster.setFromCamera(ndc, this.camera);

		const targets = this._furniture.children.filter((holder) => holder.visible);
		const hit = raycaster.intersectObjects(targets, true)[0];
		if (!hit) return null;

		if (this._view === '3d') {
			const wall = raycaster
				.intersectObjects(this._apartment.children, true)
				.find((h) => h.object.name !== 'WindowGlass' && h.object.name !== 'Floor');
			if (wall && wall.distance < hit.distance - 0.02) return null;
		}

		let node: Object3D | null = hit.object;
		while (node && node.userData['piece'] === undefined) node = node.parent;
		return node ? (node.userData['piece'] as number) : null;
	}

	// ------------------------------------------------------------------ walking

	get walking(): boolean {
		return !!this._walk;
	}

	/** Puts the camera in the apartment at eye height: WASD or arrows walk (Shift runs), dragging looks around. */
	startWalk(eyeHeight = WALK_EYE_DEFAULT): boolean {
		const project = this._project;
		if (!project || this._walk) return !!this._walk;
		if (this._view !== '3d') this.setView('3d');

		const obstacles = walkObstacles(project);
		const keys = new Set<string>();
		const canvas = this.domElement;
		let look: { id: number; x: number; y: number } | null = null;

		const typing = (e: KeyboardEvent) => {
			const t = e.target as HTMLElement | null;
			return !!t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable);
		};
		const keyDown = (e: KeyboardEvent) => {
			if (typing(e) || e.ctrlKey || e.metaKey || e.altKey) return;
			const key = e.key.toLowerCase();
			if ('wasd'.includes(key) && key.length === 1 || key.startsWith('arrow') || key === 'shift') {
				keys.add(key);
				if (key.startsWith('arrow')) e.preventDefault();
			}
		};
		const keyUp = (e: KeyboardEvent) => keys.delete(e.key.toLowerCase());
		const blur = () => keys.clear();
		const down = (e: PointerEvent) => {
			if (!e.isPrimary || e.button !== 0) return;
			look = { id: e.pointerId, x: e.clientX, y: e.clientY };
			canvas.setPointerCapture(e.pointerId);
		};
		const move = (e: PointerEvent) => {
			if (!look || e.pointerId !== look.id || !this._walk) return;
			this._walk.yaw -= (e.clientX - look.x) * 0.005;
			this._walk.pitch = Math.max(-1.3, Math.min(1.3, this._walk.pitch - (e.clientY - look.y) * 0.005));
			look = { id: e.pointerId, x: e.clientX, y: e.clientY };
			this._applyWalk();
		};
		const up = (e: PointerEvent) => {
			if (look && e.pointerId === look.id) look = null;
		};

		window.addEventListener('keydown', keyDown);
		window.addEventListener('keyup', keyUp);
		window.addEventListener('blur', blur);
		canvas.addEventListener('pointerdown', down);
		canvas.addEventListener('pointermove', move);
		canvas.addEventListener('pointerup', up);
		canvas.addEventListener('pointercancel', up);

		this._controls.enabled = false;
		this._perspective.fov = 70;
		this._perspective.updateProjectionMatrix();
		this._perspective.rotation.order = 'YXZ';
		const start = walkStart(project, obstacles);
		this._walk = {
			pos: start,
			yaw: walkHeading(start, obstacles),
			pitch: 0,
			eye: eyeHeight,
			obstacles,
			keys,
			last: performance.now(),
			stop: () => {
				window.removeEventListener('keydown', keyDown);
				window.removeEventListener('keyup', keyUp);
				window.removeEventListener('blur', blur);
				canvas.removeEventListener('pointerdown', down);
				canvas.removeEventListener('pointermove', move);
				canvas.removeEventListener('pointerup', up);
				canvas.removeEventListener('pointercancel', up);
			},
		};
		this._applyWalk();
		return true;
	}

	stopWalk(): void {
		if (!this._walk) return;
		this._walk.stop();
		this._walk = null;
		this._controls.enabled = true;
		this._perspective.rotation.order = 'XYZ';
		this._perspective.fov = 50;
		this._perspective.updateProjectionMatrix();
		this.frame();
	}

	setWalkEye(eyeHeight: number): void {
		if (!this._walk) return;
		this._walk.eye = eyeHeight;
		this._applyWalk();
	}

	private _tickWalk(): void {
		const walk = this._walk;
		if (!walk) return;
		const now = performance.now();
		const dt = Math.min(0.1, (now - walk.last) / 1000);
		walk.last = now;
		const keys = walk.keys;
		const forward = (keys.has('w') || keys.has('arrowup') ? 1 : 0) - (keys.has('s') || keys.has('arrowdown') ? 1 : 0);
		const side = (keys.has('d') ? 1 : 0) - (keys.has('a') ? 1 : 0);
		const turn = (keys.has('arrowleft') ? 1 : 0) - (keys.has('arrowright') ? 1 : 0);
		if (turn) walk.yaw += turn * 1.8 * dt;
		if (forward || side) {
			const length = Math.hypot(forward, side);
			const speed = WALK_SPEED * (keys.has('shift') ? 2 : 1) * dt;
			// plan space: forward = (-sin yaw, cos yaw), right = (cos yaw, sin yaw)
			const fx = -Math.sin(walk.yaw);
			const fz = Math.cos(walk.yaw);
			const dx = ((fx * forward + Math.cos(walk.yaw) * side) / length) * speed;
			const dz = ((fz * forward + Math.sin(walk.yaw) * side) / length) * speed;
			walk.pos = walkStep(walk.pos, dx, dz, walk.obstacles);
		}
		this._applyWalk();
	}

	private _applyWalk(): void {
		const walk = this._walk;
		if (!walk) return;
		this._perspective.position.set(walk.pos.x, this._activeY + walk.eye, -walk.pos.z);
		this._perspective.rotation.set(walk.pitch, walk.yaw, 0);
	}

	// ------------------------------------------------------------------ other floors

	/** Draws the floors other than the active one, rebuilding only those that changed. */
	private _buildOthers(building: VroomBuilding, active: number): void {
		const wanted = new Set<number>();
		building.floors.forEach((floor, index) => {
			if (index === active) return;
			wanted.add(index);
			const y = floorElevation(building, index);
			const key = JSON.stringify([y, floor.walls, floor.inner, floor.closed, floor.ox, floor.oz, floor.h0, floor.rooms, floor.finFloor, floor.finWall, floor.finCeiling, floor.finTurn, floor.finRooms, floor.finWalls, this._finish.showCeiling]);
			let entry = this._otherFloors.get(index);
			if (!entry) {
				const group = new Group();
				const apartment = new Group();
				const furniture: FurnitureSet = { group: new Group(), handles: [], key: '', run: 0 };
				group.add(apartment, furniture.group);
				this._others.add(group);
				entry = { group, apartment, furniture, key: '' };
				this._otherFloors.set(index, entry);
			}
			entry.group.position.y = y;
			if (entry.key !== key) {
				entry.key = key;
				this._buildApartment(floor, entry.apartment);
			}
			void this._buildFurniture(floor.furniture, entry.furniture);
		});

		for (const [index, entry] of this._otherFloors) {
			if (wanted.has(index)) continue;
			this._disposeStatic(entry);
			this._otherFloors.delete(index);
		}
	}

	private _disposeStatic(entry: StaticFloor): void {
		this._clearGroup(entry.apartment);
		entry.furniture.run++; // a load still on its way releases its models itself
		this._releaseFurniture(entry.furniture);
		this._others.remove(entry.group);
	}

	private _applyFloorVisibility(): void {
		for (const [index, entry] of this._otherFloors) {
			// the plan looks straight down: a floor above or below would only hide the one being edited
			entry.group.visible =
				this._view === '3d' &&
				(this._floorVisibility === 'all' || (this._floorVisibility === 'upto' && index < this._activeFloor));
		}
	}
}
