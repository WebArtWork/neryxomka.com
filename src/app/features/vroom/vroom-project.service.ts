import { Injectable, inject } from '@angular/core';
import type { SceneDocument } from '@wawjs/3d-threejs-scene';
import { FirebaseError } from 'firebase/app';
import {
	collection,
	deleteDoc,
	doc,
	getDocFromServer,
	getDocs,
	limit,
	orderBy,
	query,
	runTransaction,
	setDoc,
} from 'firebase/firestore';
import { LoadResult, PropertyShare, PropertyShareService } from '../neryxomka/property-share.service';
import { VroomFirebaseService } from './vroom-firebase.service';
import { keepForeign, vroomFromScene, vroomToScene } from './vroom-scene';
import { VroomBuilding, emptyVroomBuilding } from './vroom.interface';

export const VROOM_PROJECTS = 'vroom_projects';

/** vroom_projects/{projectId} as stored in the VRoom Firebase (see docs/vroom/VROOM-DEVELOPERS.md). */
export interface VroomProjectDoc {
	name: string;
	/** Firebase uid of the creator: a VRoom account, or "web-<neryxomka user id>" */
	ownerUid: string;
	/** the property the project is linked to (written by the API only) */
	listingId: string | null;
	/** who may open it on the web, copied from the property's share settings by the API */
	access?: { ownerId: string; public: boolean; viewers: string[] } | null;
	scene: SceneDocument;
	revision: number;
	createdAt: number;
	updatedAt: number;
	updatedBy: string;
	/** the app that wrote the last version */
	app: 'vroom' | 'web';
}

export interface VroomProjectEntry {
	id: string;
	doc: VroomProjectDoc;
	/** the apartment or house: its floors, bottom up */
	building: VroomBuilding;
}

/** The project was saved elsewhere (VRoom or another tab) after it was opened here. */
export class VroomConflictError extends Error {
	constructor(readonly revision: number) {
		super('Проєкт уже змінили в іншому місці.');
	}
}

/** Firestore keeps no undefined values: a JSON copy drops them. */
const plain = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

/**
 * Reads and writes VRoom projects in the VRoom Firestore. Linking a project to a property (and who may see
 * it) is done by the API through PropertyShareService.
 */
@Injectable({ providedIn: 'root' })
export class VroomProjectService {
	private readonly _firebase = inject(VroomFirebaseService);
	private readonly _shares = inject(PropertyShareService);

	private get _db() {
		return this._firebase.db;
	}

	async project(projectId: string): Promise<LoadResult<VroomProjectEntry>> {
		// without a token the project is read as a guest: a public one still opens
		const offline = await this._firebase.connect().then(
			() => null,
			(error: unknown) => String((error as Error)?.message ?? error),
		);
		try {
			const snap = await getDocFromServer(doc(this._db, VROOM_PROJECTS, projectId));
			if (!snap.exists()) return { ok: false, reason: 'missing' };
			return { ok: true, value: this._entry(snap.id, snap.data() as VroomProjectDoc) };
		} catch (error) {
			return error instanceof FirebaseError && error.code === 'permission-denied'
				? offline
					? { ok: false, reason: 'error', message: offline }
					: { ok: false, reason: 'forbidden' }
				: { ok: false, reason: 'error', message: String(error) };
		}
	}

	/**
	 * The projects of a property, read one by one from its projectIds (the rules check each project's own
	 * access, which a list query cannot do). Deleted projects and those the caller may not read are skipped;
	 * `failed` are the ids that could not be loaded (network, API).
	 */
	async projectsOf(share: PropertyShare): Promise<{ entries: VroomProjectEntry[]; failed: string[] }> {
		const results = await Promise.all(share.projectIds.map((id) => this.project(id)));
		const entries: VroomProjectEntry[] = [];
		const failed: string[] = [];
		results.forEach((result, index) => {
			if (result.ok) entries.push(result.value);
			else if (result.reason === 'error') failed.push(share.projectIds[index]);
		});
		return { entries: entries.sort((a, b) => a.doc.createdAt - b.doc.createdAt), failed };
	}

	/** Every VRoom project, newest first (admins only: the rules refuse the list to anyone else). */
	async allProjects(max = 100): Promise<VroomProjectEntry[]> {
		await this._firebase.connect();
		const snap = await getDocs(query(collection(this._db, VROOM_PROJECTS), orderBy('updatedAt', 'desc'), limit(max)));
		return snap.docs.map((d) => this._entry(d.id, d.data() as VroomProjectDoc));
	}

	/**
	 * A new empty project, created in the VRoom Firestore by the signed-in user and then linked to the property
	 * by the API (it becomes the primary project when the property has none).
	 */
	async createProject(propertyId: string, name: string): Promise<VroomProjectEntry> {
		await this._firebase.connect();
		const uid = this._firebase.auth.currentUser?.uid;
		if (!uid) throw new Error('Увійдіть, щоб створити 3D-проєкт.');

		const ref = doc(collection(this._db, VROOM_PROJECTS));
		const building = emptyVroomBuilding(name);
		const now = Date.now();
		const record: VroomProjectDoc = {
			name,
			ownerUid: uid,
			listingId: null,
			scene: plain(vroomToScene(building, ref.id, new Date(now).toISOString())),
			revision: 1,
			createdAt: now,
			updatedAt: now,
			updatedBy: uid,
			app: 'web',
		};

		await setDoc(ref, record);
		try {
			await this._shares.link(propertyId, ref.id);
		} catch (error) {
			// the answer may have been lost after the API linked it; a project that is not linked is removed
			const snap = await getDocFromServer(ref);
			if (snap.exists() && (snap.data() as VroomProjectDoc).listingId !== propertyId) {
				await deleteDoc(ref);
				throw error;
			}
			if (!snap.exists()) throw error;
		}
		return { id: ref.id, doc: { ...record, listingId: propertyId }, building };
	}

	/**
	 * Saves the editor state and returns the new revision. `openedRevision` is the one the working copy is based
	 * on: when the stored project has another one, nothing is written and VroomConflictError is thrown.
	 */
	async saveProject(
		projectId: string,
		building: VroomBuilding,
		openedRevision: number,
		createdAt?: string,
	): Promise<number> {
		await this._firebase.connect();
		const uid = this._firebase.auth.currentUser?.uid ?? '';
		const ref = doc(this._db, VROOM_PROJECTS, projectId);
		const scene = plain(vroomToScene(building, projectId, createdAt));

		return runTransaction(this._db, async (transaction) => {
			const snap = await transaction.get(ref);
			if (!snap.exists()) throw new Error('Проєкт видалено.');
			const record = snap.data() as VroomProjectDoc;
			const stored = record.revision ?? 0;
			if (stored !== openedRevision) throw new VroomConflictError(stored);

			const revision = stored + 1;
			transaction.update(ref, {
				name: building.name,
				scene: keepForeign(record.scene, scene),
				revision,
				updatedAt: Date.now(),
				updatedBy: uid,
				app: 'web',
			});
			return revision;
		});
	}

	/** Unlinks and deletes a project created on neryxomka (the rules allow it to its creator and admins). */
	async deleteProject(propertyId: string, projectId: string): Promise<void> {
		await this._shares.unlink(propertyId, projectId);
		await this._firebase.connect();
		await deleteDoc(doc(this._db, VROOM_PROJECTS, projectId));
	}

	private _entry(id: string, record: VroomProjectDoc): VroomProjectEntry {
		return { id, doc: record, building: vroomFromScene(record.scene, record.name) };
	}
}
