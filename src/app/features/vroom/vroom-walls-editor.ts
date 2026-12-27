import { signal } from '@angular/core';
import { VroomProject } from './vroom.interface';
import {
	DOOR_HEIGHT,
	EditResult,
	OpeningTemplate,
	VroomHistory,
	WINDOW_HEIGHT,
	WINDOW_SILL,
	WallKind,
	cloneProject,
	fitResized,
	isError,
} from './vroom-walls';

/** The three steps of building the walls in VRoom (Stages.cs): contour, interior walls and rooms, openings. */
export type WallsStage = 'outer' | 'inner' | 'openings';

/** none, draw an interior wall, place a room name, place a door, place a window. */
export type WallsTool = 'none' | 'draw' | 'room' | 'door' | 'window';

export type WallsSelection =
	| { type: 'wall'; index: number }
	| { type: 'inner'; index: number }
	| { type: 'opening'; kind: WallKind; wall: number; index: number }
	| { type: 'room'; index: number }
	| null;

/**
 * The state of the walls editor, shared by the plan overlay (pointer editing) and the side panel
 * (typed numbers). It does not own the project: it reads it through `project` and hands every change to
 * `commit`, so the page keeps one draft and its dirty flag.
 */
export class VroomWallsEditor {
	readonly stage = signal<WallsStage>('outer');
	readonly tool = signal<WallsTool>('none');
	readonly selection = signal<WallsSelection>(null);
	readonly message = signal('');
	readonly error = signal(false);
	/** bumps after every history change, for the undo and redo buttons */
	readonly historyVersion = signal(0);

	readonly door = signal<OpeningTemplate>({
		window: false,
		width: 0.9,
		height: DOOR_HEIGHT,
		sill: 0,
		hingeEnd: false,
		swingBack: false,
	});
	readonly window = signal<OpeningTemplate>({
		window: true,
		width: 1.2,
		height: WINDOW_HEIGHT,
		sill: WINDOW_SILL,
		hingeEnd: false,
		swingBack: false,
	});

	private _dragStart: VroomProject | null = null;
	private _dragChanged = false;

	constructor(
		readonly project: () => VroomProject | null,
		private readonly _commit: (project: VroomProject) => void,
		/** shared by all editors of the page: a step holds the whole floor */
		private readonly _history: VroomHistory,
	) {}

	get canUndo(): boolean {
		this.historyVersion();
		return this._history.canUndo;
	}

	get canRedo(): boolean {
		this.historyVersion();
		return this._history.canRedo;
	}

	setStage(stage: WallsStage): void {
		if (this.stage() === stage) return;
		this.stage.set(stage);
		this.tool.set('none');
		this.selection.set(null);
		this.say('');
	}

	setTool(tool: WallsTool): void {
		this.tool.set(this.tool() === tool ? 'none' : tool);
		this.selection.set(null);
	}

	say(message: string, error = false): void {
		this.message.set(message);
		this.error.set(error);
	}

	fail(message: string): void {
		this.say(message, true);
	}

	/** Commits the result of an edit with an undo step; returns true when it was applied. */
	apply(result: EditResult, select?: WallsSelection): boolean {
		const current = this.project();
		if (isError(result)) {
			this.fail(result.error);
			return false;
		}
		if (current) this._history.push(current);
		this.historyVersion.update((v) => v + 1);
		this._commit(result.project);
		if (select !== undefined) this.selection.set(select);
		this.say(result.message);
		return true;
	}

	/** A change without a message (a flag flipped in the panel), with an undo step. */
	set(project: VroomProject): void {
		const current = this.project();
		if (current) this._history.push(current);
		this.historyVersion.update((v) => v + 1);
		this._commit(project);
	}

	// ------------------------------------------------------------------ drags: one undo step per drag

	beginDrag(): void {
		this._dragStart = this.project();
		this._dragChanged = false;
	}

	dragTo(project: VroomProject | null): void {
		if (!project || !this._dragStart) return;
		if (!this._dragChanged) {
			this._history.push(this._dragStart);
			this.historyVersion.update((v) => v + 1);
			this._dragChanged = true;
		}
		this._commit(project);
	}

	endDrag(message = 'Змінено.'): void {
		const start = this._dragStart;
		const current = this.project();
		if (this._dragChanged && start && current) {
			// checked at the end only: a wall may get short and long again in one drag
			const fitted = cloneProject(current);
			if (fitResized(start, fitted)) {
				this._commit(fitted);
				message += ' Двері чи вікна, що не вміщуються, прибрано.';
			}
			this.say(message);
		}
		this._dragStart = null;
		this._dragChanged = false;
	}

	get dragging(): boolean {
		return this._dragStart !== null;
	}

	// ------------------------------------------------------------------ history

	undo(): void {
		if (this.dragging) return;
		const current = this.project();
		const prev = current ? this._history.undo(current) : null;
		if (!prev) {
			this.say('Більше нічого скасовувати.');
			return;
		}
		this.historyVersion.update((v) => v + 1);
		this.selection.set(null);
		this._commit(prev);
		this.say('Скасовано.');
	}

	redo(): void {
		if (this.dragging) return;
		const current = this.project();
		const next = current ? this._history.redo(current) : null;
		if (!next) {
			this.say('Нічого повертати.');
			return;
		}
		this.historyVersion.update((v) => v + 1);
		this.selection.set(null);
		this._commit(next);
		this.say('Повернуто.');
	}

	/** Forget the history (another project was opened). */
	reset(): void {
		this._history.clear();
		this.historyVersion.update((v) => v + 1);
		this.selection.set(null);
		this.tool.set('none');
		this.say('');
	}
}
