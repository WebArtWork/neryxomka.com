import { Component, DestroyRef, computed, effect, inject, signal, untracked, viewChild } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { UserService } from '@wawjs/ngx-bos';
import { ConfirmationService } from '@wawjs/ngx-prime/api';
import { ButtonModule } from '@wawjs/ngx-prime/button';
import { ConfirmDialogModule } from '@wawjs/ngx-prime/confirmdialog';
import { InputTextModule } from '@wawjs/ngx-prime/inputtext';
import { SelectModule } from '@wawjs/ngx-prime/select';
import { TranslateDirective } from '@wawjs/ngx-translate';
import { propertyById } from '../../../features/property/property.data';
import { TourUploadService } from '../../../features/tour/tour-upload.service';
import { TourConflictError, TourService } from '../../../features/tour/tour.service';
import { TourViewerComponent } from '../../../features/tour/tour-viewer/tour-viewer.component';
import { PropertyTour, TourScene, emptyTour, normalizeYaw, oneWayLinks } from '../../../features/tour/tour.interface';
import { ListingShareComponent } from '../../../features/vroom/listing-share/listing-share.component';
import { PropertyShare, PropertyShareService } from '../../../features/neryxomka/property-share.service';
import { UnsavedChanges, UnsavedChangesDialog } from '../../../shared/unsaved-changes/unsaved-changes';

type PageState = 'loading' | 'missing' | 'forbidden' | 'error' | 'ready';

const MAX_SCENES = 100;

/** Upload progress of one photo. */
interface UploadItem {
	id: number;
	name: string;
	state: 'working' | 'done' | 'error';
	note?: string;
}

/**
 * The 360° photo tour of a property: /property/:id/tour shows it, /property/:id/tour/edit lets the owner
 * upload panoramas and link them with arrows. It is stored in the Neryxomka Firebase and shared like the 3D
 * plan: the property's share settings decide (public, or private for the owner and the same viewer list).
 */
@Component({
	imports: [
		FormsModule,
		RouterLink,
		ButtonModule,
		ConfirmDialogModule,
		InputTextModule,
		SelectModule,
		TranslateDirective,
		TourViewerComponent,
		ListingShareComponent,
	],
	templateUrl: './property-tour.component.html',
	styleUrl: './property-tour.component.scss',
	providers: [ConfirmationService, UnsavedChangesDialog],
	host: { '(window:beforeunload)': 'onBeforeUnload($event)' },
})
export class PropertyTourComponent implements UnsavedChanges {
	private readonly _route = inject(ActivatedRoute);
	private readonly _router = inject(Router);
	private readonly _shares = inject(PropertyShareService);
	private readonly _users = inject(UserService);
	private readonly _upload = inject(TourUploadService);
	private readonly _tours = inject(TourService);
	private readonly _unsaved = inject(UnsavedChangesDialog);

	private readonly _params = toSignal(this._route.paramMap, { initialValue: this._route.snapshot.paramMap });
	private readonly _data = toSignal(this._route.data, { initialValue: this._route.snapshot.data });
	private readonly _viewer = viewChild(TourViewerComponent);
	/** the photo of the scene is on screen, so its direction can be read */
	readonly aimed = computed(() => {
		const viewer = this._viewer();
		return !!viewer && !viewer.loading() && !viewer.loadError();
	});

	readonly propertyId = computed(() => this._params().get('id') ?? '');
	readonly edit = computed(() => !!this._data()['edit']);
	readonly property = computed(() => propertyById(this.propertyId()));
	readonly title = computed(() => {
		const property = this.property();
		return property ? `${property.address}, ${property.city}` : this.propertyId();
	});

	readonly state = signal<PageState>('loading');
	readonly message = signal('');
	readonly busy = signal(false);
	readonly settings = signal<PropertyShare | null>(null);
	readonly signedIn = computed(() => !!this._users.user()?._id);
	/** the API says whether the caller owns the property (or is an admin) */
	readonly canEdit = signal(false);

	/** the saved tour, and the editor's working copy of it */
	readonly saved = signal<PropertyTour>(emptyTour());
	readonly draft = signal<PropertyTour>(emptyTour());
	readonly dirty = signal(false);
	/** The version someone else saved while this copy was open; the user picks which one to keep. */
	readonly conflict = signal<number | null>(null);
	readonly tour = computed(() => (this.edit() ? this.draft() : this.saved()));
	readonly scenes = computed(() => this.tour().scenes);

	/** the scene on screen */
	readonly activeId = signal<string | null>(null);
	readonly active = computed(() => this.scenes().find((scene) => scene.id === this.activeId()) ?? null);

	readonly uploads = signal<UploadItem[]>([]);
	readonly uploading = computed(() => this.uploads().some((item) => item.state === 'working'));
	readonly oneWay = computed(() => oneWayLinks(this.draft()));
	readonly targets = computed(() => {
		const id = this.activeId();
		return this.scenes()
			.filter((scene) => scene.id !== id)
			.map((scene) => ({ label: scene.title, value: scene.id }));
	});
	linkTarget: string | null = null;
	private _uploadId = 0;
	private _loadToken = 0;
	/** the property the working copy belongs to */
	private _draftOf: string | null = null;
	/** updatedAt of the stored tour the working copy is based on */
	private _baseAt = 0;
	private _destroyed = false;

	constructor() {
		inject(DestroyRef).onDestroy(() => (this._destroyed = true));

		effect(() => {
			const propertyId = this.propertyId();
			this._users.user();
			untracked(() => void this.load(propertyId));
		});

		// open the start scene when the tour (re)appears and nothing valid is on screen
		effect(() => {
			const tour = this.tour();
			untracked(() => {
				if (tour.scenes.some((scene) => scene.id === this.activeId())) return;
				this.activeId.set(tour.startId && tour.scenes.some((s) => s.id === tour.startId) ? tour.startId : (tour.scenes[0]?.id ?? null));
			});
		});

		// a destination is chosen for the scene on screen
		effect(() => {
			this.activeId();
			untracked(() => (this.linkTarget = null));
		});

		// only owners and admins may edit
		effect(() => {
			if (this.edit() && this.state() === 'ready' && !this.canEdit()) {
				untracked(() => void this._router.navigate(['/property', this.propertyId(), 'tour']));
			}
		});
	}

	async load(propertyId: string): Promise<void> {
		if (!propertyId) return;
		const token = ++this._loadToken;
		this.state.set('loading');
		this.message.set('');

		const result = await this._tours.load(propertyId);
		if (token !== this._loadToken) return;
		if (!result.ok) {
			this.settings.set(null);
			this.canEdit.set(false);
			this.state.set(result.reason);
			if (result.reason === 'error') this.message.set(result.message ?? '');
			return;
		}

		this.canEdit.set(result.value.canEdit);
		this.settings.set(result.value.share);
		this.saved.set(result.value.tour);
		// a reload of the same property (the user changed) keeps unsaved work
		if (this._draftOf !== propertyId || !this.dirty()) {
			this._draftOf = propertyId;
			this._baseAt = result.value.tour.updatedAt;
			this.conflict.set(null);
			this.draft.set(structuredClone(result.value.tour));
			this.dirty.set(false);
		}
		this.state.set('ready');
	}

	/** No access settings yet: the signed-in user claims the property (the API decides) and starts a tour. */
	async start(): Promise<void> {
		await this._run(async () => {
			await this._shares.claim(this.propertyId());
			if (this._destroyed) return;
			await this.load(this.propertyId());
			if (this._destroyed) return;
			await this._router.navigate(['/property', this.propertyId(), 'tour', 'edit']);
		});
	}

	// ------------------------------------------------------------------ leaving

	canLeave(): boolean | Promise<boolean> {
		return this.dirty() || this.uploading() ? this._unsaved.confirmDiscard() : true;
	}

	onBeforeUnload(event: BeforeUnloadEvent): void {
		if (this.dirty() || this.uploading()) event.preventDefault();
	}

	// ------------------------------------------------------------------ editing

	async addPhotos(input: HTMLInputElement): Promise<void> {
		const propertyId = this.propertyId();
		const files = [...(input.files ?? [])];
		input.value = '';
		if (!files.length) return;
		const room = MAX_SCENES - this.draft().scenes.length;
		if (files.length > room) {
			this.message.set(`У турі може бути не більше ${MAX_SCENES} панорам.`);
			files.splice(room);
		}

		const left = () => this._destroyed || propertyId !== this.propertyId();
		for (const file of files) {
			if (left()) break;
			const name = file.name.replace(/\.[^.]+$/, '') || 'Панорама';
			const item: UploadItem = { id: ++this._uploadId, name, state: 'working' };
			this.uploads.update((list) => [...list, item]);
			try {
				const prepared = await this._upload.prepare(file);
				const base = `${propertyId}-${name}`.replace(/[^\w-]+/g, '_').slice(0, 60);
				const [src, thumb] = await Promise.all([
					this._upload.upload(prepared.full, `${base}.webp`),
					this._upload.upload(prepared.thumb, `${base}-thumb.webp`),
				]);
				if (left()) break;
				const scene: TourScene = { id: crypto.randomUUID().slice(0, 8), title: name, src, thumb, links: [] };
				this._patch((tour) => {
					tour.scenes.push(scene);
					tour.startId ??= scene.id;
				});
				this.activeId.set(scene.id);
				this._setUpload(item, {
					state: 'done',
					note: prepared.notEquirect ? 'Фото не 2:1, панорама може виглядати розтягнутою.' : undefined,
				});
			} catch (error) {
				this._setUpload(item, { state: 'error', note: String((error as Error)?.message ?? error) });
			}
		}
		if (left()) this.uploads.set([]);
	}

	clearUploads(): void {
		this.uploads.update((list) => list.filter((item) => item.state === 'working'));
	}

	rename(scene: TourScene, title: string): void {
		const value = title.trim();
		if (!value || value === scene.title) return;
		this._patch((tour) => {
			const target = tour.scenes.find((s) => s.id === scene.id);
			if (target) target.title = value;
		});
	}

	move(scene: TourScene, step: number): void {
		this._patch((tour) => {
			const from = tour.scenes.findIndex((s) => s.id === scene.id);
			const to = from + step;
			if (from < 0 || to < 0 || to >= tour.scenes.length) return;
			const [item] = tour.scenes.splice(from, 1);
			tour.scenes.splice(to, 0, item);
		});
	}

	setStart(scene: TourScene): void {
		this._patch((tour) => (tour.startId = scene.id));
	}

	/** Removes the scene and every arrow that leads to it. (Its files stay on Cloudflare.) */
	remove(scene: TourScene): void {
		this._patch((tour) => {
			tour.scenes = tour.scenes.filter((s) => s.id !== scene.id);
			for (const s of tour.scenes) s.links = s.links.filter((link) => link.to !== scene.id);
			if (tour.startId === scene.id) tour.startId = tour.scenes[0]?.id ?? null;
		});
		if (this.linkTarget === scene.id) this.linkTarget = null;
	}

	/** Puts an arrow to `linkTarget` where the centre of the view points (one arrow per target). */
	addLink(): void {
		const from = this.activeId();
		const to = this.linkTarget;
		const viewer = this._viewer();
		if (!from || !to || !viewer || !this.aimed() || !this.targets().some((target) => target.value === to)) return;
		const yaw = normalizeYaw(viewer.yaw());
		this._patch((tour) => {
			const scene = tour.scenes.find((s) => s.id === from);
			if (scene) scene.links = [...scene.links.filter((link) => link.to !== to), { to, yaw }];
		});
		this.linkTarget = null;
	}

	removeLink(to: string): void {
		const from = this.activeId();
		this._patch((tour) => {
			const scene = tour.scenes.find((s) => s.id === from);
			if (scene) scene.links = scene.links.filter((link) => link.to !== to);
		});
	}

	showLink(yaw: number): void {
		this._viewer()?.lookAt(yaw);
	}

	open(id: string): void {
		this.activeId.set(id);
	}

	titleOf(id: string): string {
		return this.scenes().find((scene) => scene.id === id)?.title ?? id;
	}

	discard(): void {
		this.draft.set(structuredClone(this.saved()));
		this._baseAt = this.saved().updatedAt;
		this.conflict.set(null);
		this.dirty.set(false);
	}

	/** Conflict: replace the other version with this one. */
	async keepMine(): Promise<void> {
		const updatedAt = this.conflict();
		if (updatedAt === null) return;
		this._baseAt = updatedAt;
		this.conflict.set(null);
		await this.save();
	}

	/** Conflict: drop the local changes and open the other version. */
	async takeTheirs(): Promise<void> {
		this.dirty.set(false);
		this.conflict.set(null);
		await this.load(this.propertyId());
	}

	async save(): Promise<void> {
		const propertyId = this.propertyId();
		const draft = this.draft();
		await this._run(async () => {
			let saved: PropertyTour;
			try {
				saved = await this._tours.save(propertyId, draft, this._baseAt);
			} catch (error) {
				if (!(error instanceof TourConflictError)) throw error;
				if (this._draftOf === propertyId) this.conflict.set(error.updatedAt);
				return;
			}
			if (this._draftOf !== propertyId) return;
			this._baseAt = saved.updatedAt;
			this.conflict.set(null);
			this.saved.set(saved);
			// every edit replaces the draft: a new one means edits made during the save, still unsaved
			if (this.draft() !== draft) return;
			this.draft.set(structuredClone(saved));
			this.dirty.set(false);
		});
	}

	private _patch(change: (tour: PropertyTour) => void): void {
		const tour = structuredClone(this.draft());
		change(tour);
		this.draft.set(tour);
		this.dirty.set(true);
	}

	private _setUpload(item: UploadItem, patch: Partial<UploadItem>): void {
		this.uploads.update((list) => list.map((entry) => (entry.id === item.id ? { ...entry, ...patch } : entry)));
	}

	private async _run(action: () => Promise<void>): Promise<void> {
		this.busy.set(true);
		this.message.set('');
		try {
			await action();
		} catch (error) {
			this.message.set(String((error as Error)?.message ?? error));
		} finally {
			this.busy.set(false);
		}
	}
}
