import { Injectable, inject, signal } from '@angular/core';
import { collection, getDocs } from 'firebase/firestore';
import { NeryxomkaFirebaseService } from '../neryxomka/neryxomka-firebase.service';
import { setProperties } from './property.data';
import { Property } from './property.interface';

export const PROPERTIES = 'properties';

/** Loads the properties from the Neryxomka Firestore (public read) into property.data. */
@Injectable({ providedIn: 'root' })
export class PropertyStore {
	private readonly _firebase = inject(NeryxomkaFirebaseService);
	private _loading: Promise<void> | null = null;

	readonly loaded = signal(false);
	readonly error = signal('');

	load(): Promise<void> {
		this._loading ??= this._load().finally(() => (this._loading = null));
		return this._loading;
	}

	private async _load(): Promise<void> {
		try {
			const snap = await getDocs(collection(this._firebase.db, PROPERTIES));
			setProperties(snap.docs.map((d) => ({ ...(d.data() as Omit<Property, '_id'>), _id: d.id })));
			this.error.set('');
			this.loaded.set(true);
		} catch (error) {
			this.error.set(String((error as Error)?.message ?? error));
			console.error('[properties]', error);
		}
	}
}
