import { Component, DestroyRef, computed, effect, inject, signal, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { UserService } from '@wawjs/ngx-bos';
import { ConfirmationService } from '@wawjs/ngx-prime/api';
import { ButtonModule } from '@wawjs/ngx-prime/button';
import { ConfirmDialogModule } from '@wawjs/ngx-prime/confirmdialog';
import { InputTextModule } from '@wawjs/ngx-prime/inputtext';
import { SelectButtonModule } from '@wawjs/ngx-prime/selectbutton';
import { TranslateDirective } from '@wawjs/ngx-translate';
import { map } from 'rxjs';
import { propertyById } from '../../../features/property/property.data';
import { ListingShareComponent } from '../../../features/vroom/listing-share/listing-share.component';
import { PropertyShare, PropertyShareService } from '../../../features/neryxomka/property-share.service';
import { VroomConflictError, VroomProjectEntry, VroomProjectService } from '../../../features/vroom/vroom-project.service';
import { VroomPlanEditorComponent } from '../../../features/vroom/vroom-plan-editor/vroom-plan-editor.component';
import { VroomFloorVisibility, VroomRenderer, VroomView } from '../../../features/vroom/vroom-renderer';
import { VroomViewerComponent } from '../../../features/vroom/vroom-viewer/vroom-viewer.component';
import { VroomFurnitureEditor } from '../../../features/vroom/vroom-furniture-editor';
import { VroomFurnitureOverlayComponent } from '../../../features/vroom/vroom-furniture-overlay/vroom-furniture-overlay.component';
import { VroomFurniturePanelComponent } from '../../../features/vroom/vroom-furniture-panel/vroom-furniture-panel.component';
import { VroomFinishEditor } from '../../../features/vroom/vroom-finish-editor';
import { VroomFinishOverlayComponent } from '../../../features/vroom/vroom-finish-overlay/vroom-finish-overlay.component';
import { VroomFinishPanelComponent } from '../../../features/vroom/vroom-finish-panel/vroom-finish-panel.component';
import { syncBuildingInfra } from '../../../features/vroom/vroom-infra-auto';
import { VroomInfraEditor } from '../../../features/vroom/vroom-infra-editor';
import { VroomInfraOverlayComponent } from '../../../features/vroom/vroom-infra-overlay/vroom-infra-overlay.component';
import { VroomInfraPanelComponent } from '../../../features/vroom/vroom-infra-panel/vroom-infra-panel.component';
import { VroomHistory } from '../../../features/vroom/vroom-walls';
import { VroomWallsEditor } from '../../../features/vroom/vroom-walls-editor';
import { VroomWallsPanelComponent } from '../../../features/vroom/vroom-walls-panel/vroom-walls-panel.component';
import {
	VroomBuilding,
	VroomEditMode,
	VroomProject,
	defaultFloorName,
	emptyVroomProject,
	isVroomEditMode,
} from '../../../features/vroom/vroom.interface';
import { UnsavedChanges, UnsavedChangesDialog } from '../../../shared/unsaved-changes/unsaved-changes';
import { ThemeState } from '../../../theme/app.theme';

type PageState = 'loading' | 'no-3d' | 'forbidden' | 'error' | 'ready';

@Component({
	imports: [
		FormsModule,
		RouterLink,
		ButtonModule,
		ConfirmDialogModule,
		InputTextModule,
		SelectButtonModule,
		TranslateDirective,
		VroomViewerComponent,
		VroomPlanEditorComponent,
		VroomWallsPanelComponent,
		VroomInfraOverlayComponent,
		VroomInfraPanelComponent,
		VroomFurnitureOverlayComponent,
		VroomFurniturePanelComponent,
		VroomFinishOverlayComponent,
		VroomFinishPanelComponent,
		ListingShareComponent,
	],
	templateUrl: './property-3d.component.html',
	styleUrl: './property-3d.component.scss',
	providers: [ConfirmationService, UnsavedChangesDialog],
	host: { '(window:beforeunload)': 'onBeforeUnload($event)' },
})
export class Property3dComponent implements UnsavedChanges {
	private readonly _route = inject(ActivatedRoute);
	private readonly _router = inject(Router);
	private readonly _projects = inject(VroomProjectService);
	private readonly _shares = inject(PropertyShareService);
	private readonly _users = inject(UserService);
	private readonly _theme = inject(ThemeState);
	private readonly _unsaved = inject(UnsavedChangesDialog);

	private readonly _params = toSignal(this._route.paramMap, { initialValue: this._route.snapshot.paramMap });
	private readonly _query = toSignal(this._route.queryParamMap.pipe(map((q) => q.get('project'))), {
		initialValue: this._route.snapshot.queryParamMap.get('project'),
	});

	readonly propertyId = computed(() => this._params().get('id') ?? '');
	readonly editMode = computed<VroomEditMode | null>(() => {
		const mode = this._params().get('editMode');
		return isVroomEditMode(mode) ? mode : null;
	});
	readonly property = computed(() => propertyById(this.propertyId()));
	readonly title = computed(() => {
		const property = this.property();
		return property ? `${property.address}, ${property.city}` : this.propertyId();
	});

	readonly state = signal<PageState>('loading');
	readonly message = signal('');
	readonly busy = signal(false);
	readonly settings = signal<PropertyShare | null>(null);
	readonly projects = signal<VroomProjectEntry[]>([]);
	/** how many linked projects could not be loaded */
	readonly failed = signal(0);
	readonly admin = signal(false);
	readonly signedIn = computed(() => !!this._users.user()?._id);

	/** The project on screen: ?project=, else the primary one, else the first. */
	readonly current = computed<VroomProjectEntry | null>(() => this._pick(this._query()));

	/** The editor's working copy of the current project: the whole building (saved with save()). */
	readonly building = signal<VroomBuilding | null>(null);
	/** the floor being viewed and edited */
	readonly floor = signal(0);
	readonly floorVisibility = signal<VroomFloorVisibility>('all');
	/** walking through the floor in the 3D view (viewing only) */
	readonly walk = signal(false);
	readonly eyeHeight = signal(1.7);
	readonly eyeOptions = [
		{ label: '1.5 м', value: 1.5 },
		{ label: '1.7 м', value: 1.7 },
		{ label: '1.9 м', value: 1.9 },
	];
	readonly walking = computed(() => this.walk() && this.view() === '3d' && !this.editMode());
	/** The floor the edit tools work on. */
	readonly draft = computed<VroomProject | null>(() => {
		const building = this.building();
		return building ? (building.floors[Math.min(this.floor(), building.floors.length - 1)] ?? null) : null;
	});
	readonly floorOptions = computed(() =>
		(this.building()?.floors ?? []).map((floor, index) => ({
			label: floor.floorName || defaultFloorName(index),
			value: index,
		})),
	);
	readonly visibilityOptions = [
		{ label: 'Усі', value: 'all' },
		{ label: 'До цього', value: 'upto' },
		{ label: 'Лише цей', value: 'only' },
	];
	readonly dirty = signal(false);
	/** The revision someone else saved while this copy was open; the user picks which version to keep. */
	readonly conflict = signal<number | null>(null);

	readonly owner = computed(() => this._shares.isOwner(this.settings()));
	readonly canEdit = computed(() => this.owner() || this.admin());
	readonly dark = computed(() => this._theme.mode() === 'dark');
	readonly view = signal<VroomView>('3d');
	/** the viewer's renderer, for the plan editor */
	readonly renderer = signal<VroomRenderer | null>(null);
	/** one undo history for all tabs: undoing a wall must not take back furniture placed after it */
	private readonly _history = new VroomHistory();
	/** the walls editor works on the draft and marks it dirty */
	readonly walls = new VroomWallsEditor(
		() => this.draft(),
		(project) => this.change(project),
		this._history,
	);
	/** the networks editor (tab Інфраструктура) works on the draft too */
	readonly infra = new VroomInfraEditor(
		() => this.draft(),
		(project) => this.change(project),
		this._history,
	);
	/** the furniture editor works on the draft too */
	readonly furniture = new VroomFurnitureEditor(
		() => this.draft(),
		(project) => this.change(project),
		this._history,
	);
	/** the finishes editor works on the draft too */
	readonly finish = new VroomFinishEditor(
		() => this.draft(),
		(project) => this.change(project),
		this._history,
	);
	private _draftOf: string | null = null;
	/** the stored revision the working copy is based on */
	private _baseRevision = 0;
	private _loadToken = 0;
	private _loadedFor = '';
	private _destroyed = false;

	readonly modes: { mode: VroomEditMode | null; label: string; icon: string }[] = [
		{ mode: null, label: 'Перегляд', icon: 'pi pi-eye' },
		{ mode: 'walls', label: 'Стіни', icon: 'pi pi-th-large' },
		{ mode: 'furniture', label: 'Меблі', icon: 'pi pi-box' },
		{ mode: 'infra', label: 'Інфраструктура', icon: 'pi pi-bolt' },
		{ mode: 'finish', label: 'Оздоблення', icon: 'pi pi-palette' },
	];
	readonly viewOptions = [
		{ label: '3D', value: '3d' },
		{ label: 'План', value: 'plan' },
	];

	newProjectName = '';
	linkProjectId = '';

	constructor() {
		inject(DestroyRef).onDestroy(() => (this._destroyed = true));

		// (re)load when the property or the signed-in user changes
		effect(() => {
			const propertyId = this.propertyId();
			this._users.user();
			untracked(() => void this.load(propertyId));
		});

		// a new current project gives a fresh working copy
		effect(() => {
			const entry = this.current();
			untracked(() => {
				// a save or reload of the same project: keep unsaved work, and the undo history when nothing is newer
				if (
					entry &&
					entry.id === this._draftOf &&
					this.building() &&
					(this.dirty() || (entry.doc.revision ?? 0) <= this._baseRevision)
				) {
					return;
				}
				this._draftOf = entry?.id ?? null;
				this._baseRevision = entry?.doc.revision ?? 0;
				this.conflict.set(null);
				this.building.set(entry ? structuredClone(entry.building) : null);
				this.floor.set(0);
				this.dirty.set(false);
				this.walls.reset();
				this.infra.reset();
				this.finish.reset();
				this.furniture.reset();
			});
		});

		// only owners and admins may open an edit mode
		effect(() => {
			if (this.editMode() && this.state() === 'ready' && !this.canEdit()) {
				untracked(() => void this._router.navigate(['/property', this.propertyId(), '3d']));
			}
		});

		effect(() => {
			const mode = this.editMode();
			untracked(() => {
				this.view.set(mode === 'walls' ? 'plan' : '3d');
				if (mode) this.walk.set(false);
				// a rule warning left open belongs to its tab: the change stays
				this.infra.keep();
			});
		});
	}

	async load(propertyId: string): Promise<void> {
		if (!propertyId) return;
		const token = ++this._loadToken;
		this.state.set('loading');
		this.message.set('');
		this.failed.set(0);
		if (this._loadedFor !== propertyId) {
			this._loadedFor = propertyId;
			this.settings.set(null);
			this.projects.set([]);
		}

		const result = await this._shares.share(propertyId);
		const admin = await this._shares.isAdmin().catch(() => false);
		if (token !== this._loadToken) return;
		this.admin.set(admin);
		if (!result.ok) {
			// a network error keeps the working copy for the next try
			if (result.reason !== 'error') {
				this.settings.set(null);
				this.projects.set([]);
			}
			this.state.set(result.reason === 'missing' ? 'no-3d' : result.reason === 'forbidden' ? 'forbidden' : 'error');
			if (result.reason === 'error') this.message.set(result.message ?? '');
			return;
		}

		const { entries, failed } = await this._projects.projectsOf(result.value);
		if (token !== this._loadToken) return;
		// a project that was open already and failed to reload stays as it was
		const kept = this.projects().filter((entry) => failed.includes(entry.id));
		this.settings.set(result.value);
		this.projects.set([...entries, ...kept].sort((a, b) => a.doc.createdAt - b.doc.createdAt));
		this.failed.set(failed.length);
		if (failed.length && !this.projects().length) {
			this.state.set('error');
			return;
		}
		this.state.set('ready');
	}

	// ------------------------------------------------------------------ owner actions

	/** First 3D project of a property: claims the property's 3D settings, then creates an empty project. */
	async start(): Promise<void> {
		await this._run(async () => {
			const propertyId = this.propertyId();
			const name = this.newProjectName.trim() || 'Квартира 1';
			await this._shares.claim(propertyId);
			await this._projects.createProject(propertyId, name);
			if (this._left(propertyId)) return;
			this.newProjectName = '';
			await this.load(propertyId);
		});
	}

	async createProject(): Promise<void> {
		await this._run(async () => {
			const propertyId = this.propertyId();
			const name = this.newProjectName.trim() || `Квартира ${this.projects().length + 1}`;
			await this._pinCurrent();
			const entry = await this._projects.createProject(propertyId, name);
			if (this._left(propertyId)) return;
			this.newProjectName = '';
			await this.load(propertyId);
			if (!this._left(propertyId)) await this.select(entry.id);
		});
	}

	async setPrimary(projectId: string): Promise<void> {
		await this._run(async () => {
			await this._pinCurrent();
			const propertyId = this.propertyId();
			const share = await this._shares.update(propertyId, { primaryProjectId: projectId });
			if (!this._left(propertyId)) this.settings.set(share);
		});
	}

	async unlink(projectId: string): Promise<void> {
		if (projectId === this._draftOf && this.dirty() && !(await this._unsaved.confirmDiscard())) return;
		await this._run(async () => {
			const propertyId = this.propertyId();
			await this._shares.unlink(propertyId, projectId);
			if (!this._left(propertyId)) await this.load(propertyId);
		});
	}

	/** Admins link an existing VRoom project by its id. */
	async link(): Promise<void> {
		const projectId = this.linkProjectId.trim();
		if (!projectId) return;
		await this._run(async () => {
			await this._pinCurrent();
			const propertyId = this.propertyId();
			await this._shares.link(propertyId, projectId);
			if (this._left(propertyId)) return;
			this.linkProjectId = '';
			await this.load(propertyId);
		});
	}

	/** Opens a project. With unsaved changes the route guard asks first. */
	async select(projectId: string): Promise<boolean> {
		// the page was left while a request was on its way: do not pull the user back
		if (this._destroyed) return false;
		return this._router.navigate([], { relativeTo: this._route, queryParams: { project: projectId }, queryParamsHandling: 'merge' });
	}

	/** True when the page was closed or shows another property than when a request started. */
	private _left(propertyId: string): boolean {
		return this._destroyed || propertyId !== this.propertyId();
	}

	/** Keeps the project being edited on screen when the primary project changes. */
	private async _pinCurrent(): Promise<void> {
		if (this.editMode() && this._draftOf && this._query() !== this._draftOf) await this.select(this._draftOf);
	}

	/** The project shown for a ?project= value. */
	private _pick(query: string | null): VroomProjectEntry | null {
		const list = this.projects();
		const wanted = query ?? this.settings()?.primaryProjectId ?? null;
		return list.find((entry) => entry.id === wanted) ?? list[0] ?? null;
	}

	// ------------------------------------------------------------------ leaving

	canLeave(nextUrl: string): boolean | Promise<boolean> {
		if (!this.dirty()) return true;
		// between edit modes only :editMode changes: the route config is the same, so Angular keeps this component and its copy
		const url = this._router.parseUrl(nextUrl);
		const [page, id, section, mode, ...rest] = (url.root.children['primary']?.segments ?? []).map((s) => s.path);
		const sameEditor =
			!!this.editMode() &&
			page === 'property' &&
			id === this.propertyId() &&
			section === '3d' &&
			isVroomEditMode(mode ?? null) &&
			!rest.length;
		if (sameEditor && this._pick(url.queryParamMap.get('project'))?.id === this._draftOf) return true;
		return this._unsaved.confirmDiscard();
	}

	onBeforeUnload(event: BeforeUnloadEvent): void {
		if (this.dirty()) event.preventDefault();
	}

	modeLink(mode: VroomEditMode | null): string[] {
		return mode ? ['/property', this.propertyId(), '3d', mode] : ['/property', this.propertyId(), '3d'];
	}

	// ------------------------------------------------------------------ editing

	/** The edit tools call this after every change of the working copy. */
	change(project: VroomProject): void {
		this.building.update((building) => {
			if (!building) return building;
			const floors = building.floors.slice();
			floors[Math.min(this.floor(), floors.length - 1)] = project;
			return { ...building, floors };
		});
		this.dirty.set(true);
	}

	// ------------------------------------------------------------------ floors

	selectFloor(index: number): void {
		const building = this.building();
		if (!building || index < 0 || index >= building.floors.length || index === this.floor()) return;
		this.floor.set(index);
		this.walls.reset();
		this.infra.reset();
		this.finish.reset();
		this.furniture.reset();
	}

	/** Adds a floor on top of the building and switches to it. */
	addFloor(): void {
		const building = this.building();
		if (!building) return;
		const index = building.floors.length;
		const floor = emptyVroomProject(building.name, defaultFloorName(index));
		this.building.set({ ...building, floors: [...building.floors, floor] });
		this.dirty.set(true);
		this.selectFloor(index);
	}

	/** Copies the walls, rooms and openings of the active floor onto a new floor above it (a typical block of flats). */
	duplicateFloor(): void {
		const building = this.building();
		const source = this.draft();
		if (!building || !source) return;
		const index = building.floors.length;
		const copy = structuredClone(source);
		copy.floorName = defaultFloorName(index);
		copy.furniture = [];
		copy.infra = [];
		copy.infraMode = 2;
		copy.infraSig = '';
		copy.infraManual = false;
		this.building.set({ ...building, floors: [...building.floors, copy] });
		this.dirty.set(true);
		this.selectFloor(index);
	}

	renameFloor(name: string): void {
		const project = this.draft();
		if (!project) return;
		this.change({ ...project, floorName: name.trim().slice(0, 40) });
	}

	/** Removes the active floor (the ground floor stays). */
	removeFloor(): void {
		const building = this.building();
		const index = this.floor();
		if (!building || building.floors.length < 2) return;
		this.building.set({ ...building, floors: building.floors.filter((_, i) => i !== index) });
		this.dirty.set(true);
		this.floor.set(Math.max(0, index - 1));
		this.walls.reset();
		this.infra.reset();
		this.finish.reset();
		this.furniture.reset();
	}

	async save(): Promise<void> {
		const entry = this.current();
		const draft = this.building();
		if (!entry || !draft) return;
		await this._run(async () => {
			// the plan may have changed without a visit to the networks tab, which keeps them in step
			const building = syncBuildingInfra(draft);
			if (building !== draft) this.building.set(building);
			let revision: number;
			try {
				revision = await this._projects.saveProject(entry.id, building, this._baseRevision, entry.doc.scene.createdAt);
			} catch (error) {
				if (!(error instanceof VroomConflictError)) throw error;
				if (this._draftOf === entry.id) this.conflict.set(error.revision);
				return;
			}
			// another project may have been opened meanwhile, and edits made during the save are still unsaved
			if (this._draftOf === entry.id) {
				this._baseRevision = revision;
				this.conflict.set(null);
				this.dirty.set(this.building() !== building);
			}
			this.projects.update((list) =>
				list.map((item) =>
					item.id === entry.id
						? { ...item, doc: { ...item.doc, name: building.name, revision }, building: structuredClone(building) }
						: item,
				),
			);
		});
	}

	/** Conflict: replace the other version with this one. */
	async keepMine(): Promise<void> {
		const revision = this.conflict();
		if (revision === null) return;
		this._baseRevision = revision;
		this.conflict.set(null);
		await this.save();
	}

	/** Conflict: drop the local changes and open the other version. */
	async takeTheirs(): Promise<void> {
		this.dirty.set(false);
		this.conflict.set(null);
		// a failed reload must not bring the old copy back
		const stale = this._draftOf;
		this.projects.update((list) => list.filter((entry) => entry.id !== stale));
		await this.load(this.propertyId());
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
