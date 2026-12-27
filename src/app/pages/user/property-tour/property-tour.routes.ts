import { Routes } from '@angular/router';
import { unsavedChangesGuard } from '../../../shared/unsaved-changes/unsaved-changes';

// Mounted at property/:id/tour (view) and property/:id/tour/edit (data.edit) in app.routes.ts.
export const routes: Routes = [
	{
		path: '',
		canDeactivate: [unsavedChangesGuard],
		loadComponent: () => import('./property-tour.component').then((m) => m.PropertyTourComponent),
	},
];
