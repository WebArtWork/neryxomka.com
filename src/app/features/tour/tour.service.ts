import { Injectable, inject } from '@angular/core';
import { doc, getDocFromServer, runTransaction } from 'firebase/firestore';
import { NeryxomkaFirebaseService } from '../neryxomka/neryxomka-firebase.service';
import { PropertyShare, PropertyShareService } from '../neryxomka/property-share.service';
import { PropertyTour, emptyTour } from './tour.interface';

export const TOURS = 'tours';

export interface TourResponse {
	tour: PropertyTour;
	share: PropertyShare;
	/** the caller owns the property (or is an admin) */
	canEdit: boolean;
}

export type TourLoad =
	| { ok: true; value: TourResponse }
	| { ok: false; reason: 'missing' | 'forbidden' | 'error'; message?: string };

/** The tour was saved elsewhere (another tab or person) after it was opened here. */
export class TourConflictError extends Error {
	constructor(readonly updatedAt: number) {
		super('Тур уже змінили в іншому місці.');
	}
}

/**
 * The 360° photo tour of a property: tours/{propertyId} in the Neryxomka Firebase. The rules let through whoever
 * may see the property (its property_shares document) and let only the owner and admins write.
 */
@Injectable({ providedIn: 'root' })
export class TourService {
	private readonly _firebase = inject(NeryxomkaFirebaseService);
	private readonly _shares = inject(PropertyShareService);

	async load(propertyId: string): Promise<TourLoad> {
		const share = await this._shares.share(propertyId);
		if (!share.ok) return share;

		try {
			const snap = await getDocFromServer(doc(this._firebase.db, TOURS, propertyId));
			const data = snap.exists() ? (snap.data() as Partial<PropertyTour>) : null;
			const canEdit = this._shares.isOwner(share.value) || (await this._firebase.isAdmin());
			return {
				ok: true,
				value: {
					tour: { ...emptyTour(), ...data, scenes: data?.scenes ?? [] },
					share: share.value,
					canEdit,
				},
			};
		} catch (error) {
			return { ok: false, reason: 'error', message: String((error as Error)?.message ?? error) };
		}
	}

	/**
	 * Saves the tour. `openedAt` is the updatedAt of the version the working copy is based on (0 = none): when the
	 * stored tour has another one, nothing is written and TourConflictError is thrown.
	 */
	async save(propertyId: string, tour: PropertyTour, openedAt: number): Promise<PropertyTour> {
		await this._firebase.connect();
		const saved: PropertyTour = {
			scenes: JSON.parse(JSON.stringify(tour.scenes)),
			startId: tour.startId,
			updatedAt: Math.max(Date.now(), openedAt + 1),
		};
		const ref = doc(this._firebase.db, TOURS, propertyId);
		await runTransaction(this._firebase.db, async (transaction) => {
			const snap = await transaction.get(ref);
			const stored = snap.exists() ? ((snap.data() as PropertyTour).updatedAt ?? 0) : 0;
			if (stored !== openedAt) throw new TourConflictError(stored);
			transaction.set(ref, { ...saved, updatedBy: this._firebase.userId ?? '' });
		});
		return saved;
	}
}
