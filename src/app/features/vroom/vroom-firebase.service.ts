import { Injectable } from '@angular/core';
import { environment } from '@env';
import { WebFirebase } from '../firebase/web-firebase';

/**
 * The VRoom Firebase project (vroom-8ef42): only VRoom projects (vroom_projects). Neryxomka's own data is in
 * the Neryxomka project (NeryxomkaFirebaseService).
 */
@Injectable({ providedIn: 'root' })
export class VroomFirebaseService extends WebFirebase {
	constructor() {
		super(environment.vroomFirebase, 'vroom', 'VRoom');
	}
}
