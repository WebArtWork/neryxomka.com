import { Injectable } from '@angular/core';
import { environment } from '@env';
import { WebFirebase } from '../firebase/web-firebase';

/**
 * The Neryxomka Firebase project (neryxomka-app): properties, property_shares (who may see a property's 3D
 * plan and tour) and tours. Rules: firestore.rules at the root of this repo.
 */
@Injectable({ providedIn: 'root' })
export class NeryxomkaFirebaseService extends WebFirebase {
	constructor() {
		super(environment.neryxomkaFirebase, 'neryxomka', 'Neryxomka');
	}
}
