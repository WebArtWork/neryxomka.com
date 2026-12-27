/**
 * The Three.js side of the finishes: turns the vertex arrays of vroom-finish-surfaces.ts into meshes with the
 * procedural coverings of the catalog (textures in metres, so a covering has the same size everywhere), and
 * builds the highlight of the selection. VroomRenderer owns one of these and calls it from _buildApartment.
 */
import {
	BufferGeometry,
	CanvasTexture,
	Color,
	DoubleSide,
	FrontSide,
	Float32BufferAttribute,
	Group,
	Mesh,
	MeshBasicMaterial,
	MeshStandardMaterial,
	RepeatWrapping,
	SRGBColorSpace,
} from 'three';
import { FinishItem, finishCanvas } from './vroom-finish-catalog';
import { hasFinishes } from './vroom-finish';
import { FinishSelection, FinishSurfaces, SurfaceBucket, buildFinishHighlight, buildFinishSurfaces } from './vroom-finish-surfaces';
import { roomsOf } from './vroom-rooms';
import { VroomProject } from './vroom.interface';

export class VroomFinishView {
	/** show the ceilings (only the 3D view asks for them) */
	showCeiling = false;
	/** draw the ceilings see-through, so they can be chosen from above */
	ghostCeiling = false;

	private readonly _materials = new Map<string, MeshStandardMaterial>();
	private readonly _textures: CanvasTexture[] = [];
	private _threshold: MeshStandardMaterial | null = null;
	private _highlight: MeshBasicMaterial | null = null;

	constructor(private readonly _anisotropy: () => number) {}

	/** Adds the coverings of one floor to `target` (a group in the floor's own coordinates). Nothing is added when no covering is set. */
	build(project: VroomProject, target: Group): void {
		if (!hasFinishes(project) && !this.showCeiling) return;
		const rooms = roomsOf(project);
		if (!rooms.ok || !rooms.rooms.length) return;
		const surfaces = buildFinishSurfaces(project, rooms, { ceilings: this.showCeiling });

		const group = new Group();
		group.name = 'Finishes';
		for (const bucket of surfaces.floors) group.add(this._mesh(bucket, this._material(bucket.item, false), 'FinishFloor'));
		for (const bucket of surfaces.walls) group.add(this._mesh(bucket, this._material(bucket.item, false), 'FinishWalls'));
		for (const bucket of surfaces.ceilings) {
			const mesh = this._mesh(bucket, this._material(bucket.item, true), 'FinishCeiling');
			mesh.userData['noPick'] = true;
			group.add(mesh);
		}
		if (surfaces.thresholds.length) {
			const geometry = new BufferGeometry();
			geometry.setAttribute('position', new Float32BufferAttribute(surfaces.thresholds, 3));
			geometry.computeVertexNormals();
			const mesh = new Mesh(geometry, this._thresholdMaterial());
			mesh.name = 'FinishThresholds';
			mesh.userData['noPick'] = true;
			group.add(mesh);
		}
		if (group.children.length) target.add(group);
	}

	/** The highlight of the selection (a translucent mesh), or null. */
	highlight(project: VroomProject, selection: FinishSelection): Mesh | null {
		const rooms = roomsOf(project);
		if (!rooms.ok) return null;
		const surfaces: FinishSurfaces = buildFinishSurfaces(project, rooms, { ceilings: false });
		const positions = buildFinishHighlight(project, rooms, surfaces, selection);
		if (!positions.length) return null;
		const geometry = new BufferGeometry();
		geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
		const mesh = new Mesh(geometry, (this._highlight ??= new MeshBasicMaterial({
			color: 0x4099ff,
			transparent: true,
			opacity: 0.35,
			side: DoubleSide,
			depthWrite: false,
			polygonOffset: true,
			polygonOffsetFactor: -3,
			polygonOffsetUnits: -3,
		})));
		mesh.name = 'FinishSelection';
		mesh.renderOrder = 5;
		mesh.userData['noPick'] = true;
		return mesh;
	}

	dispose(): void {
		for (const material of this._materials.values()) material.dispose();
		this._materials.clear();
		for (const texture of this._textures) texture.dispose();
		this._textures.length = 0;
		this._threshold?.dispose();
		this._highlight?.dispose();
		this._threshold = null;
		this._highlight = null;
	}

	private _mesh(bucket: SurfaceBucket, material: MeshStandardMaterial, name: string): Mesh {
		const geometry = new BufferGeometry();
		geometry.setAttribute('position', new Float32BufferAttribute(bucket.positions, 3));
		geometry.setAttribute('uv', new Float32BufferAttribute(bucket.uvs, 2));
		geometry.computeVertexNormals();
		const mesh = new Mesh(geometry, material);
		mesh.name = name;
		return mesh;
	}

	private _material(item: FinishItem, ceiling: boolean): MeshStandardMaterial {
		const ghost = ceiling && this.ghostCeiling;
		const key = `${item.id}|${ceiling ? (ghost ? 'g' : 'c') : 'f'}`;
		let material = this._materials.get(key);
		if (material) return material;

		material = new MeshStandardMaterial({
			roughness: Math.min(1, Math.max(0.15, 1 - item.gloss * 0.8)),
			metalness: 0,
			// a ceiling is seen from below only; the see-through one is seen from both sides
			side: ceiling && !ghost ? FrontSide : DoubleSide,
			transparent: ghost,
			opacity: ghost ? 0.78 : 1,
			polygonOffset: true,
			polygonOffsetFactor: -2,
			polygonOffsetUnits: -2,
		});
		if (item.plain) material.color = new Color(item.a);
		else {
			const texture = new CanvasTexture(finishCanvas(item));
			texture.wrapS = texture.wrapT = RepeatWrapping;
			texture.colorSpace = SRGBColorSpace;
			texture.anisotropy = this._anisotropy();
			texture.needsUpdate = true;
			this._textures.push(texture);
			material.map = texture;
		}
		this._materials.set(key, material);
		return material;
	}

	private _thresholdMaterial(): MeshStandardMaterial {
		return (this._threshold ??= new MeshStandardMaterial({
			color: new Color(0.78, 0.77, 0.74),
			metalness: 0.85,
			roughness: 0.4,
			side: DoubleSide,
		}));
	}
}
