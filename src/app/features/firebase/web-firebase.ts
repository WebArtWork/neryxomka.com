import { HttpErrorResponse } from '@angular/common/http';
import { inject } from '@angular/core';
import { UserService } from '@wawjs/ngx-bos';
import { HttpService } from '@wawjs/ngx-http';
import { FirebaseApp, FirebaseOptions, getApps, initializeApp } from 'firebase/app';
import { Auth, inMemoryPersistence, initializeAuth, signInWithCustomToken, signOut } from 'firebase/auth';
import { Firestore, getFirestore } from 'firebase/firestore';
import { firstValueFrom } from 'rxjs';

/** Firebase renews its session by itself, so the API is asked again this often whether the user is still signed in. */
const SESSION_CHECK_MS = 10 * 60_000;

/**
 * One Firebase project as seen from neryxomka. Neryxomka users sign in to the waw API, not to Firebase, so
 * `connect()` trades the API session for a Firebase custom token (POST /api/neryxomka/firebase-token,
 * uid "web-<user id>", claims wid and webAdmin) before reading or writing Firestore. Guests stay signed out
 * and see only what the rules allow everyone. The Firebase session is kept in memory only, so it never outlives
 * the neryxomka one in the browser's storage.
 */
export abstract class WebFirebase {
	private readonly _http = inject(HttpService);
	private readonly _users = inject(UserService);

	private _app: FirebaseApp | null = null;
	private _auth: Auth | null = null;
	private _connecting: Promise<string | null> | null = null;
	/** when the API last confirmed the session */
	private _confirmedAt = 0;

	protected constructor(
		private readonly _options: FirebaseOptions,
		/** the Firebase app name in this page, and the project the API mints tokens for */
		private readonly _project: 'vroom' | 'neryxomka',
		private readonly _label: string,
	) {}

	get app(): FirebaseApp {
		this._app ??= getApps().find((app) => app.name === this._project) ?? initializeApp(this._options, this._project);
		return this._app;
	}

	get auth(): Auth {
		this._auth ??= initializeAuth(this.app, { persistence: inMemoryPersistence });
		return this._auth;
	}

	get db(): Firestore {
		return getFirestore(this.app);
	}

	/** The neryxomka user id when a user is signed in to the API. */
	get userId(): string | null {
		const id = this._users.user()?._id;
		return id && this._http.header('token') ? String(id) : null;
	}

	/** Matches the Firebase session to the neryxomka one; resolves with the user id (null for a guest). */
	connect(): Promise<string | null> {
		this._connecting ??= this._connect().finally(() => (this._connecting = null));
		return this._connecting;
	}

	/** True for API admins (the webAdmin claim). */
	async isAdmin(): Promise<boolean> {
		const user = this.auth.currentUser;
		if (!user) return false;
		const token = await user.getIdTokenResult();
		return token.claims['webAdmin'] === true;
	}

	private async _connect(): Promise<string | null> {
		// the user may sign in, out or change while a token is on its way: go on until both sessions match
		for (;;) {
			const userId = this.userId;
			const current = this.auth.currentUser;

			const matches = current?.uid === (userId ? `web-${userId}` : undefined);
			if (matches && (!userId || Date.now() - this._confirmedAt < SESSION_CHECK_MS)) return userId;
			// never go on as the previous user, also when the token request fails
			if (current && !matches) await signOut(this.auth);
			if (!userId) continue;

			let response: { token?: string } | false;
			try {
				response = (await firstValueFrom(
					this._http.post('/api/neryxomka/firebase-token', { project: this._project }),
				)) as { token?: string } | false;
			} catch (error) {
				const refused = error instanceof HttpErrorResponse && (error.status === 401 || error.status === 403);
				if (this.userId !== userId) continue;
				// the API is out of reach: a session it confirmed before goes on for now
				if (matches && !refused) return userId;
				if (this.auth.currentUser) await signOut(this.auth);
				throw error;
			}

			if (this.userId !== userId) continue;
			if (!response || !response.token) {
				if (this.auth.currentUser) await signOut(this.auth);
				throw new Error(`Не вдалося підключитися до ${this._label}.`);
			}

			const { user } = await signInWithCustomToken(this.auth, response.token);
			if (user.uid !== `web-${userId}`) {
				await signOut(this.auth);
				throw new Error(`Не вдалося підключитися до ${this._label}.`);
			}
			this._confirmedAt = Date.now();
		}
	}
}
