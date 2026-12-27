import { HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { HttpService } from '@wawjs/ngx-http';
import { FirebaseError } from 'firebase/app';
import { doc, getDocFromServer } from 'firebase/firestore';
import { firstValueFrom } from 'rxjs';
import { NeryxomkaFirebaseService } from './neryxomka-firebase.service';

export const PROPERTY_SHARES = 'property_shares';

export type ShareVisibility = 'private' | 'public';

/** property_shares/{propertyId} (Neryxomka Firebase): who may see the property's 3D plan and 360° tour. */
export interface PropertyShare {
	id: string;
	/** neryxomka user id of the owner */
	ownerId: string;
	visibility: ShareVisibility;
	/** neryxomka user ids allowed to see a private property */
	viewers: string[];
	/** linked VRoom projects (vroom_projects in the VRoom Firebase) */
	projectIds: string[];
	primaryProjectId: string | null;
	createdAt: number;
	updatedAt: number;
}

export type LoadResult<T> =
	| { ok: true; value: T }
	| { ok: false; reason: 'missing' | 'forbidden' | 'error'; message?: string };

/**
 * Reads the share settings of a property from the Neryxomka Firestore. Every change goes through the API,
 * which also copies the access onto the linked VRoom projects.
 */
@Injectable({ providedIn: 'root' })
export class PropertyShareService {
	private readonly _firebase = inject(NeryxomkaFirebaseService);
	private readonly _http = inject(HttpService);

	get userId(): string | null {
		return this._firebase.userId;
	}

	async share(propertyId: string): Promise<LoadResult<PropertyShare>> {
		// without a token the property is read as a guest: a public one still opens
		const offline = await this._firebase.connect().then(
			() => null,
			(error: unknown) => String((error as Error)?.message ?? error),
		);
		try {
			// from the server: the rules do not check what is cached
			const snap = await getDocFromServer(doc(this._firebase.db, PROPERTY_SHARES, propertyId));
			if (!snap.exists()) return { ok: false, reason: 'missing' };
			return { ok: true, value: { ...(snap.data() as Omit<PropertyShare, 'id'>), id: snap.id } };
		} catch (error) {
			return error instanceof FirebaseError && error.code === 'permission-denied'
				? offline
					? { ok: false, reason: 'error', message: offline }
					: { ok: false, reason: 'forbidden' }
				: { ok: false, reason: 'error', message: String((error as Error)?.message ?? error) };
		}
	}

	isAdmin(): Promise<boolean> {
		return this._firebase.isAdmin();
	}

	isOwner(share: PropertyShare | null): boolean {
		return !!share && share.ownerId === this._firebase.userId;
	}

	/** Makes the signed-in user the owner of a property without share settings yet (the API decides). */
	claim(propertyId: string): Promise<PropertyShare> {
		return this._post('claim', { propertyId });
	}

	update(
		propertyId: string,
		patch: Partial<Pick<PropertyShare, 'visibility' | 'viewers' | 'primaryProjectId'>>,
	): Promise<PropertyShare> {
		return this._post('settings', { propertyId, ...patch });
	}

	link(propertyId: string, projectId: string): Promise<PropertyShare> {
		return this._post('link', { propertyId, projectId });
	}

	unlink(propertyId: string, projectId: string): Promise<PropertyShare> {
		return this._post('unlink', { propertyId, projectId });
	}

	private async _post(action: string, body: object): Promise<PropertyShare> {
		try {
			const response = (await firstValueFrom(this._http.post(`/api/neryxomka/property3d/${action}`, body))) as
				| PropertyShare
				| false;
			if (!response) throw new Error('Сервер не відповів.');
			return response;
		} catch (error) {
			if (error instanceof HttpErrorResponse) {
				const body = error.error as { error?: string } | null;
				throw new Error((typeof body === 'object' && body?.error) || error.message);
			}
			throw error;
		}
	}
}
