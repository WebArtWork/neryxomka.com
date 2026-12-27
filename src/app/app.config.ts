import {
	ApplicationConfig,
	inject,
	provideAppInitializer,
	provideZonelessChangeDetection,
} from '@angular/core';
import { PropertyStore } from './features/property/property.store';
import {
	PreloadAllModules,
	provideRouter,
	withInMemoryScrolling,
	withPreloading,
} from '@angular/router';
import {
	provideNgxAce,
	registerAceMode,
	registerAceTheme,
} from '@wawjs/ngx-ace';
import { provideNgxCore } from '@wawjs/ngx-core';
import { provideNgxCrud } from '@wawjs/ngx-crud';
import { provideNgxHttp } from '@wawjs/ngx-http';
import { provideNgxSocket } from '@wawjs/ngx-socket';
import { provideNgxTinymce } from '@wawjs/ngx-tinymce';
import { provideTranslate } from '@wawjs/ngx-translate';
import { provideNgxPrime } from '@wawjs/ngx-prime/config';
import { definePreset } from '@wawjs/css-prime-styled';
import Aura from '@wawjs/css-prime-themes/aura';

/** Walnut actions and warm, timber-toned surfaces from the house mark. */
const NeryxomkaPreset = definePreset(Aura, {
	semantic: {
		primary: {
			50: '#faf3e9',
			100: '#f5e2cb',
			200: '#f3d6b7',
			300: '#f1c89e',
			400: '#e0ae77',
			500: '#86502f',
			600: '#6c3e25',
			700: '#59321e',
			800: '#4a2b1b',
			900: '#392419',
			950: '#271a12',
		},
		colorScheme: {
			light: {
				surface: {
					0: '#fffcf8', 50: '#f7f3ed', 100: '#eee7dd', 200: '#e3d9cc',
					300: '#cbbdae', 400: '#a99a8b', 500: '#786a60', 600: '#706258',
					700: '#51463d', 800: '#35281f', 900: '#29201a', 950: '#201916',
				},
				primary: { contrastColor: '#fffaf3' },
			},
			dark: {
				surface: {
					0: '#fcf3e8', 50: '#f7eee3', 100: '#e8ded3', 200: '#dacdc0',
					300: '#cbbbad', 400: '#bdb0a3', 500: '#938377', 600: '#79695d',
					700: '#493e35', 800: '#322b26', 900: '#2b2521', 950: '#201c19',
				},
				primary: { contrastColor: '#302117' },
			},
		},
	},
});
import { NgxBosConfig, ngxBosProvide } from '@wawjs/ngx-bos';
import { io } from 'socket.io-client';
import { environment } from '@env';
import { provideFormComponents } from './app.formcomponents';
import { routes } from './app.routes';
import { tinymceConfig } from './tinymce.config';
import { wawjsConfig } from './wawjs.config';

registerAceMode('javascript', () =>
	import('ace-builds/src-noconflict/mode-javascript'),
);
registerAceTheme('clouds', () =>
	import('ace-builds/src-noconflict/theme-clouds'),
);
registerAceTheme('github', () =>
	import('ace-builds/src-noconflict/theme-github'),
);

export const appConfig: ApplicationConfig = {
	providers: [
		provideZonelessChangeDetection(),
		// properties come from the Neryxomka Firebase; the app does not wait for them
		provideAppInitializer(() => void inject(PropertyStore).load()),
		ngxBosProvide({
			appId: environment.appId,
			url: environment.url,
			roles: environment.roles,
			userFields:
				(environment as unknown as { userFields?: string[] })
					.userFields ?? [],
			userForm:
				(environment as unknown as {
					userForm?: NgxBosConfig['userForm'];
				}).userForm ?? [],
			defaultUserThumb: 'default.png',
		}),
		provideFormComponents(),
		provideNgxCore(wawjsConfig),
		provideNgxHttp(wawjsConfig),
		provideNgxCrud(wawjsConfig),
		provideNgxSocket({ ...wawjsConfig, io }),
		provideNgxAce({
			mode: 'text',
			theme: 'github',
			useWorker: false,
		}),
		provideTranslate({
			defaultLanguage: environment.defaultLanguageCode,
			languages: environment.languages,
			folder: '/i18n/',
			persistLanguage: true,
		}),
		provideNgxPrime({
			theme: {
				preset: NeryxomkaPreset,
				options: { darkModeSelector: "[data-mode='dark']" },
			},
		}),
		provideNgxTinymce(tinymceConfig),
		provideRouter(
			routes,
			withPreloading(PreloadAllModules),
			withInMemoryScrolling({ scrollPositionRestoration: 'enabled' }),
		),
	],
};
