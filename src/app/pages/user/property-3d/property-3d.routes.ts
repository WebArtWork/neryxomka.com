import { Routes } from '@angular/router';
import { unsavedChangesGuard } from '../../../shared/unsaved-changes/unsaved-changes';

// Mounted twice in app.routes.ts, at property/:id/3d and property/:id/3d/:editMode, so both params sit
// on the same route.
export const routes: Routes = [
	{
		path: '',
		canDeactivate: [unsavedChangesGuard],
		// ?project= switches the project, so the guard has to run for it too
		runGuardsAndResolvers: 'paramsOrQueryParamsChange',
		loadComponent: () =>
			import('./property-3d.component').then((m) => m.Property3dComponent),
	},
];
