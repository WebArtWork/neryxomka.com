import { Routes } from '@angular/router';
import { MetaGuard } from '@wawjs/ngx-core';
import { adminsGuard, authenticatedGuard, guestGuard } from '@wawjs/ngx-bos';
import { publicPageMeta } from './seo/public-page-meta';

export const routes: Routes = [
	{
		path: '',
		pathMatch: 'full',
		canActivate: [MetaGuard],
		loadComponent: () =>
			import('./layouts/user/user.component').then(
				(m) => m.UserComponent,
			),
		data: {
			meta: publicPageMeta('home'),
		},
		loadChildren: () =>
			import('./pages/guest/home/home.routes').then((m) => m.routes),
	},
	{
		path: '',
		canActivate: [guestGuard],
		loadComponent: () =>
			import('./layouts/user/user.component').then(
				(m) => m.UserComponent,
			),
		children: [
			{
				path: 'sign',
				canActivate: [MetaGuard],
				data: {
					meta: publicPageMeta('sign'),
				},
				loadChildren: () =>
					import('./pages/guest/sign/sign.routes').then(
						(m) => m.routes,
					),
			},
		],
	},
	{
		path: '',
		canActivate: [authenticatedGuard],
		loadComponent: () =>
			import('./layouts/user/user.component').then(
				(m) => m.UserComponent,
			),
		children: [
			{
				path: 'profile',
				canActivate: [MetaGuard],
				data: {
					meta: {
						title: 'Мій профіль',
						description:
							'Керуйте особистими даними профілю Neryxomka: ім’я, телефон, фото та коротка інформація про себе.',
					},
				},
				loadChildren: () =>
					import('./pages/user/profile/profile.routes').then(
						(m) => m.routes,
					),
			},
			{
				path: 'editor',
				canActivate: [MetaGuard],
				data: {
					meta: {
						title: 'Редактор',
						description:
							'Перевірте форми додавання об’єктів, оголошень, комплексів, агентств та агентів у Neryxomka.',
						index: false,
					},
				},
				loadChildren: () =>
					import('./pages/user/editor/editor.routes').then(
						(m) => m.routes,
					),
			},
			{
				path: 'share-profile',
				canActivate: [MetaGuard],
				data: {
					shareKind: 'profile',
					meta: {
						title: 'Поділитися профілем',
						description: 'Відскануйте QR-код, щоб відкрити мій профіль Neryxomka.',
						index: false,
					},
				},
				loadChildren: () =>
					import('./pages/user/share/share.routes').then(
						(m) => m.routes,
					),
			},
		],
	},
	{
		// Publicly browsable pages — accessible whether signed in or not.
		path: '',
		loadComponent: () =>
			import('./layouts/user/user.component').then(
				(m) => m.UserComponent,
			),
		children: [
			{
				path: 'settings',
				canActivate: [MetaGuard],
				data: {
					meta: {
						title: 'Мої налаштування',
						description: 'Налаштування облікового запису Neryxomka.',
						index: false,
					},
				},
				loadChildren: () =>
					import('./pages/user/settings/settings.routes').then(
						(m) => m.routes,
					),
			},
			{
				path: 'share',
				canActivate: [MetaGuard],
				data: {
					shareKind: 'app',
					meta: publicPageMeta('share'),
				},
				loadChildren: () =>
					import('./pages/user/share/share.routes').then(
						(m) => m.routes,
					),
			},
			{
				path: 'for-users',
				canActivate: [MetaGuard],
				data: {
					meta: publicPageMeta('for-users'),
				},
				loadChildren: () =>
					import('./pages/user/for-users/for-users.routes').then(
						(m) => m.routes,
					),
			},
			{
				path: 'for-agents',
				canActivate: [MetaGuard],
				data: {
					meta: publicPageMeta('for-agents'),
				},
				loadChildren: () =>
					import('./pages/user/for-agents/for-agents.routes').then(
						(m) => m.routes,
					),
			},
			{
				path: 'for-developers',
				canActivate: [MetaGuard],
				data: {
					meta: publicPageMeta('for-developers'),
				},
				loadChildren: () =>
					import('./pages/user/for-developers/for-developers.routes').then(
						(m) => m.routes,
					),
			},
			{
				path: 'for-agencies',
				canActivate: [MetaGuard],
				data: {
					meta: publicPageMeta('for-agencies'),
				},
				loadChildren: () =>
					import('./pages/user/for-agencies/for-agencies.routes').then(
						(m) => m.routes,
					),
			},
			{
				path: 'for-property-owners',
				canActivate: [MetaGuard],
				data: {
					meta: publicPageMeta('for-property-owners'),
				},
				loadChildren: () =>
					import('./pages/user/for-property-owners/for-property-owners.routes').then(
						(m) => m.routes,
					),
			},
			{
				path: 'feed',
				canActivate: [MetaGuard],
				data: {
					meta: publicPageMeta('feed'),
				},
				loadChildren: () =>
					import('./pages/user/feed/feed.routes').then(
						(m) => m.routes,
					),
			},
			{
				path: 'properties',
				canActivate: [MetaGuard],
				data: {
					meta: publicPageMeta('properties'),
				},
				loadChildren: () =>
					import('./pages/user/properties/properties.routes').then(
						(m) => m.routes,
					),
			},
			{
				path: 'agencies',
				canActivate: [MetaGuard],
				data: {
					meta: publicPageMeta('agencies'),
				},
				loadChildren: () =>
					import('./pages/user/agencies/agencies.routes').then(
						(m) => m.routes,
					),
			},
			{
				path: 'developers',
				canActivate: [MetaGuard],
				data: {
					meta: publicPageMeta('developers'),
				},
				loadChildren: () =>
					import('./pages/user/developers/developers.routes').then(
						(m) => m.routes,
					),
			},
			{
				path: 'explore',
				canActivate: [MetaGuard],
				data: {
					meta: publicPageMeta('explore'),
				},
				loadChildren: () =>
					import('./pages/user/explore/explore.routes').then(
						(m) => m.routes,
					),
			},
			{
				path: 'map',
				canActivate: [MetaGuard],
				data: {
					meta: publicPageMeta('map'),
				},
				loadChildren: () =>
					import('./pages/user/map/map.routes').then(
						(m) => m.routes,
					),
			},
			{
				path: 'property/:id/3d',
				canActivate: [MetaGuard],
				data: {
					meta: publicPageMeta('property-3d'),
				},
				loadChildren: () =>
					import('./pages/user/property-3d/property-3d.routes').then(
						(m) => m.routes,
					),
			},
			{
				path: 'property/:id/3d/:editMode',
				canActivate: [MetaGuard],
				data: {
					meta: {
						title: 'Редактор 3D-плану',
						description: 'Редагування 3D-плану об’єкта нерухомості.',
						index: false,
					},
				},
				loadChildren: () =>
					import('./pages/user/property-3d/property-3d.routes').then(
						(m) => m.routes,
					),
			},
			{
				path: 'property/:id/tour',
				canActivate: [MetaGuard],
				data: {
					meta: publicPageMeta('property-tour'),
				},
				loadChildren: () =>
					import('./pages/user/property-tour/property-tour.routes').then(
						(m) => m.routes,
					),
			},
			{
				path: 'property/:id/tour/edit',
				canActivate: [MetaGuard],
				data: {
					edit: true,
					meta: {
						title: 'Редактор 360° туру',
						description: 'Завантаження панорам і стрілок переходу 360° туру.',
						index: false,
					},
				},
				loadChildren: () =>
					import('./pages/user/property-tour/property-tour.routes').then(
						(m) => m.routes,
					),
			},
			{
				path: 'property/:id',
				canActivate: [MetaGuard],
				data: {
					meta: publicPageMeta('property'),
				},
				loadChildren: () =>
					import('./pages/user/property/property.routes').then(
						(m) => m.routes,
					),
			},
			{
				path: 'listing/:id',
				canActivate: [MetaGuard],
				data: {
					meta: publicPageMeta('listing'),
				},
				loadChildren: () =>
					import('./pages/user/listing/listing.routes').then(
						(m) => m.routes,
					),
			},
			{
				path: 'records/:id',
				canActivate: [MetaGuard],
				data: {
					meta: publicPageMeta('records'),
				},
				loadChildren: () =>
					import('./pages/user/records/records.routes').then(
						(m) => m.routes,
					),
			},
			{
				path: 'complex/:id',
				canActivate: [MetaGuard],
				data: {
					meta: publicPageMeta('complex'),
				},
				loadChildren: () =>
					import('./pages/user/complex/complex.routes').then(
						(m) => m.routes,
					),
			},
			{
				path: 'developer/:id',
				canActivate: [MetaGuard],
				data: {
					meta: publicPageMeta('developer'),
				},
				loadChildren: () =>
					import('./pages/user/developer/developer.routes').then(
						(m) => m.routes,
					),
			},
			{
				path: 'agency/:id',
				canActivate: [MetaGuard],
				data: {
					meta: publicPageMeta('agency'),
				},
				loadChildren: () =>
					import('./pages/user/agency/agency.routes').then(
						(m) => m.routes,
					),
			},
			{
				path: 'agent/:id',
				canActivate: [MetaGuard],
				data: {
					meta: publicPageMeta('agent'),
				},
				loadChildren: () =>
					import('./pages/user/agent/agent.routes').then(
						(m) => m.routes,
					),
			},
			{
				path: 'client/:id',
				canActivate: [MetaGuard],
				data: {
					meta: publicPageMeta('client'),
				},
				loadChildren: () =>
					import('./pages/user/client/client.routes').then(
						(m) => m.routes,
					),
			},
		],
	},
	{
		path: 'admin',
		canActivate: [adminsGuard],
		loadComponent: () =>
			import('./layouts/user/user.component').then(
				(m) => m.UserComponent,
			),
		children: [
			{
				path: 'users',
				canActivate: [MetaGuard],
				data: {
					meta: {
						title: 'Користувачі',
						description: 'Адміністрування користувачів Neryxomka.',
						index: false,
					},
				},
				loadChildren: () =>
					import('@wawjs/ngx-bos').then((m) => m.usersRoutes),
			},
			{
				path: 'clients',
				canActivate: [MetaGuard],
				data: {
					meta: {
						title: 'Клієнти',
						description: 'Адміністрування клієнтів Neryxomka.',
						index: false,
					},
				},
				loadChildren: () =>
					import('@wawjs/ngx-bos').then((m) => m.clientsRoutes),
			},
		],
	},
	{
		path: '**',
		redirectTo: 'profile',
		pathMatch: 'full',
	},
];
