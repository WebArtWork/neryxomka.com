export const environment = {
	roles: [],
	production: true,
	appId: 'appId',
	url: 'https://it.webart.work',
	contact: {
		slug: 'neryxomka.com',
	},
	// Two Firebase projects, both public web configs by design (the Firestore rules decide access):
	// neryxomkaFirebase holds neryxomka's own data (properties, property_shares, tours; rules in
	// firestore.rules), vroomFirebase only the VRoom projects, shared with the VRoom game, Assetra and
	// OpenUnity (rules in docs/vroom/firestore.rules; appId is that project's "Neryxomka" web app).
	neryxomkaFirebase: {
		apiKey: 'AIzaSyBAOEPcFuC1FvBkZMzhyqrfTEVej0xJVjA',
		authDomain: 'neryxomka-app.firebaseapp.com',
		projectId: 'neryxomka-app',
		storageBucket: 'neryxomka-app.firebasestorage.app',
		messagingSenderId: '326913905637',
		appId: '1:326913905637:web:817944f0c393101404950c',
		measurementId: 'G-L6RKW6FC4E',
	},
	vroomFirebase: {
		apiKey: 'AIzaSyDDvvPlZfa7RSmpZUaqHTHqu7LK9yXgQxc',
		authDomain: 'vroom-8ef42.firebaseapp.com',
		projectId: 'vroom-8ef42',
		storageBucket: 'vroom-8ef42.firebasestorage.app',
		messagingSenderId: '398914265119',
		appId: '1:398914265119:web:41e51a170dceb07018752a',
	},
	sign: {
		logo: '',
		email: '',
		password: '',
	},
	image: {
		default: 'https://neryxomka.com/logo-wood.png',
		logo: 'https://neryxomka.com/logo-wood.png',
	},
	defaultLanguageCode: 'ua',
	languages: [
		{
			code: 'ua',
			name: 'Ukrainian',
			nativeName: '\u0423\u043a\u0440\u0430\u0457\u043d\u0441\u044c\u043a\u0430',
		},
		{ code: 'cs', name: 'Czech', nativeName: '\u010ce\u0161tina' },
		{ code: 'de', name: 'German', nativeName: 'Deutsch' },
		{ code: 'el', name: 'Greek', nativeName: '\u0395\u03bb\u03bb\u03b7\u03bd\u03b9\u03ba\u03ac' },
		{ code: 'en', name: 'English', nativeName: 'English' },
		{ code: 'es', name: 'Spanish', nativeName: 'Espa\u00f1ol' },
		{ code: 'fr', name: 'French', nativeName: 'Fran\u00e7ais' },
		{ code: 'hu', name: 'Hungarian', nativeName: 'Magyar' },
		{ code: 'it', name: 'Italian', nativeName: 'Italiano' },
		{ code: 'nl', name: 'Dutch', nativeName: 'Nederlands' },
		{ code: 'pl', name: 'Polish', nativeName: 'Polski' },
		{ code: 'pt', name: 'Portuguese', nativeName: 'Portugu\u00eas' },
		{ code: 'ro', name: 'Romanian', nativeName: 'Rom\u00e2n\u0103' },
		{ code: 'sv', name: 'Swedish', nativeName: 'Svenska' },
	],
};
