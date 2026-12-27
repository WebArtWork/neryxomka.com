import { Injectable, inject, signal } from '@angular/core';
import { collection, getDocsFromServer } from 'firebase/firestore';
import { NeryxomkaFirebaseService } from '../neryxomka/neryxomka-firebase.service';
import { setProperties } from './property.data';
import { Property } from './property.interface';

export const PROPERTIES = 'properties';

/** Loads the properties from the Neryxomka Firestore (public read) into property.data; tries again after a failure. */
@Injectable({ providedIn: 'root' })
export class PropertyStore {
	private readonly _firebase = inject(NeryxomkaFirebaseService);
	private _loading: Promise<void> | null = null;
	private _retry: ReturnType<typeof setTimeout> | undefined;
	private _failures = 0;

	readonly loaded = signal(false);
	readonly error = signal('');

	constructor() {
		globalThis.addEventListener?.('online', () => {
			if (!this.loaded()) void this.load();
		});
	}

	load(): Promise<void> {
		clearTimeout(this._retry);
		this._loading ??= this._load().finally(() => (this._loading = null));
		return this._loading;
	}

	private async _load(): Promise<void> {
		try {
			const snap = await getDocsFromServer(collection(this._firebase.db, PROPERTIES));
			setProperties(snap.docs.map((d) => ({ ...(d.data() as Omit<Property, '_id'>), _id: d.id })));
			this.error.set('');
			this.loaded.set(true);
			this._failures = 0;
		} catch (error) {
			this.error.set(String((error as Error)?.message ?? error));
			console.error('[properties]', error);
			// 5 s, 10 s, 20 s... up to a minute
			this._retry = setTimeout(() => void this.load(), Math.min(60_000, 5000 * 2 ** this._failures++));
		}
	}
}
