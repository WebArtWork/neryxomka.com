import { signal } from '@angular/core';
import { Vec2 } from './vroom-geometry';
import {
	FALLBACK_BOX,
	MAX_HANG,
	PieceBox,
	SizeOf,
	addPiece,
	clearFurniture,
	deletePiece,
	liftPiece,
	magnetHeight,
	normalizePiece,
	repeat360,
	replacePiece,
	setPieceHeight,
	slideAlong,
	snapToGrid,
	standIssue,
	toggleHang,
	turnPiece,
	wallSnap,
} from './vroom-furniture';
import { VroomRenderer } from './vroom-renderer';
import { EditResult, VroomHistory, isError } from './vroom-walls';
import { VroomPiece, VroomProject } from './vroom.interface';

/** The piece on the cursor: a new one from the catalog, or a placed one picked up to move. */
export interface FurnitureCarry {
	piece: VroomPiece;
	/** the index of the placed piece being moved; null for a new one */
	from: number | null;
	/** the pointer has been over the floor at least once (until then there is nothing to draw) */
	positioned: boolean;
	valid: boolean;
	reason: string;
	/** the person turned it by hand: it no longer turns itself to a wall */
	manualTurn: boolean;
	/** the last place where it could stand (the piece slides along walls from it) */
	lastValid: VroomPiece | null;
	/** the height the pointer asked for, before it clings to a neighbour's level */
	yFree: number;
}

/**
 * The state of the furniture editor, shared by the canvas overlay (pointer: ghost, pick, move, turn) and the side
 * panel (catalog, the selected piece). It does not own the project: it reads the floor through `project` and hands
 * every change to `commit`, the same way as the walls editor. The undo history lives here.
 */
export class VroomFurnitureEditor {
	/** index (in the floor's furniture) of the selected piece */
	readonly selection = signal<number | null>(null);
	/** the piece under the pointer */
	readonly hover = signal<number | null>(null);
	readonly carry = signal<FurnitureCarry | null>(null);
	/** the title of the model being downloaded */
	readonly loading = signal('');
	readonly message = signal('');
	readonly error = signal(false);
	/** bumps after every history change, for the undo and redo buttons */
	readonly historyVersion = signal(0);
	/** bumps when a model's size became known (collision and frames depend on it) */
	readonly boxVersion = signal(0);

	private readonly _boxes = new Map<string, PieceBox>();
	private readonly _pending = new Map<string, Promise<PieceBox | null>>();
	private _renderer: VroomRenderer | null = null;
	private _dragStart: VroomProject | null = null;
	private _dragChanged = false;
	private _placeToken = 0;

	/** the size of a loaded model (null until it is loaded) */
	readonly sizeOf: SizeOf = (url) => this._boxes.get(url) ?? null;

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

	/** The size of a piece's model, a stand-in while it loads. */
	boxOf(url: string): PieceBox {
		this.boxVersion();
		return this._boxes.get(url) ?? FALLBACK_BOX;
	}

	/** The overlay hands the viewer's renderer over (it loads the models and knows their sizes). */
	attach(renderer: VroomRenderer | null): void {
		this._renderer = renderer;
		this.ensureBoxes();
	}

	/** Loads the models of the floor's furniture to know their sizes. */
	ensureBoxes(): void {
		for (const piece of this.project()?.furniture ?? []) void this._ensureBox(piece.url, piece.title);
	}

	private _ensureBox(url: string, title: string): Promise<PieceBox | null> {
		const known = this._boxes.get(url);
		if (known) return Promise.resolve(known);
		const renderer = this._renderer;
		if (!renderer) return Promise.resolve(null);
		let pending = this._pending.get(url);
		if (!pending) {
			pending = renderer
				.modelBox(url, title)
				.then((box) => {
					if (box) {
						this._boxes.set(url, box);
						this.boxVersion.update((v) => v + 1);
					}
					return box;
				})
				.catch(() => null)
				.finally(() => this._pending.delete(url));
			this._pending.set(url, pending);
		}
		return pending;
	}

	say(message: string, error = false): void {
		this.message.set(message);
		this.error.set(error);
	}

	fail(message: string): void {
		this.say(message, true);
	}

	// ------------------------------------------------------------------ committing

	/** Commits the result of an edit with an undo step; returns true when it was applied. */
	apply(result: EditResult, select?: number | null): boolean {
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

	/** The piece the selection points at. */
	selected(): VroomPiece | null {
		const index = this.selection();
		return index === null ? null : (this.project()?.furniture[index] ?? null);
	}

	// ------------------------------------------------------------------ the catalog: placing a model

	/** A model chosen in the catalog follows the pointer until it is put down. */
	async startPlacing(title: string, url: string): Promise<void> {
		const project = this.project();
		if (!project) return;
		if (!project.walls.length) {
			this.fail('Спочатку побудуйте стіни квартири.');
			return;
		}
		this.cancelCarry(false);
		this.selection.set(null);
		const token = ++this._placeToken;
		this.loading.set(title);
		this.say(`Завантажуємо «${title}»...`);
		const box = await this._ensureBox(url, title);
		if (token !== this._placeToken) return;
		this.loading.set('');
		if (!box) {
			this.fail(`Не вдалося завантажити «${title}».`);
			return;
		}
		this.carry.set({
			piece: { title, url, x: 0, y: 0, z: 0, angle: 0 },
			from: null,
			positioned: false,
			valid: false,
			reason: '',
			manualTurn: false,
			lastValid: null,
			yFree: 0,
		});
		this.say(`«${title}»: клацніть, щоб поставити. R: повернути, Shift: ставити ще, Alt: вільно, Esc: закінчити.`);
	}

	/** A copy of the selected piece follows the pointer. */
	copySelected(): void {
		const piece = this.selected();
		if (!piece) return;
		this.cancelCarry(false);
		this.carry.set({
			piece: { ...piece },
			from: null,
			positioned: true,
			valid: false,
			reason: 'Тут уже стоять інші меблі.',
			manualTurn: true,
			lastValid: null,
			yFree: piece.y,
		});
		this.say(`Копія «${piece.title}»: клацніть, щоб поставити. Esc: закінчити.`);
	}

	/** Picks a placed piece up to move it. */
	beginMove(index: number): void {
		const piece = this.project()?.furniture[index];
		if (!piece) return;
		this.cancelCarry(false);
		this.selection.set(index);
		this.carry.set({
			piece: { ...piece },
			from: index,
			positioned: true,
			valid: true,
			reason: '',
			manualTurn: false,
			lastValid: { ...piece },
			yFree: piece.y,
		});
		this.say(`«${piece.title}»: клацніть, щоб поставити. R: повернути, Esc: повернути на місце.`);
	}

	/** Ends the carrying: a piece picked up from the apartment stays where it was, a new one is dropped. */
	cancelCarry(message = true): void {
		const carry = this.carry();
		this._placeToken++;
		this.loading.set('');
		if (!carry) return;
		this.carry.set(null);
		if (message) this.say(carry.from !== null ? 'Повернуто на місце.' : 'Готово.');
	}

	// ------------------------------------------------------------------ moving the carried piece

	private _check(carry: FurnitureCarry, piece: VroomPiece, slide: boolean): FurnitureCarry {
		const project = this.project();
		if (!project) return carry;
		let placed = piece;
		let reason = standIssue(project, placed, carry.from, this.sizeOf);
		let lastValid = carry.lastValid;
		if (!reason) lastValid = placed;
		else if (slide && lastValid) {
			const slid = slideAlong(project, placed, lastValid, carry.from, this.sizeOf);
			if (slid) {
				placed = slid;
				reason = null;
				lastValid = slid;
			}
		}
		return { ...carry, piece: placed, positioned: true, valid: !reason, reason: reason ?? '', lastValid };
	}

	/**
	 * The pointer is at `point` on the floor: like in The Sims the piece follows it on the grid, and near a wall it
	 * turns its back to it and stands flush; Alt places it freely.
	 */
	moveCarry(point: Vec2, free = false): void {
		const carry = this.carry();
		const project = this.project();
		if (!carry || !project) return;
		const box = this.boxOf(carry.piece.url);
		let p = free ? point : snapToGrid(point);
		let angle = carry.piece.angle;
		if (!free && !carry.manualTurn) {
			const snap = wallSnap(project, box, p);
			if (snap) {
				p = snap.pos;
				angle = snap.yaw;
			}
		}
		this.carry.set(this._check(carry, { ...carry.piece, x: p.x, z: p.z, angle }, true));
	}

	/** Ctrl: the pointer lifts the piece instead of moving it (`dy` metres, up is positive). */
	liftCarry(dy: number): void {
		const carry = this.carry();
		const project = this.project();
		if (!carry || !project) return;
		const yFree = Math.min(Math.max(carry.yFree + dy, 0), MAX_HANG);
		const y = magnetHeight(project, carry.from, yFree);
		this.carry.set(this._check({ ...carry, yFree }, { ...carry.piece, y }, false));
	}

	/** Lifts the carried piece by a step (PageUp, PageDown). */
	stepCarryHeight(delta: number): void {
		const carry = this.carry();
		if (!carry) return;
		const y = Math.min(Math.max(Math.round((carry.piece.y + delta) * 100) / 100, 0), MAX_HANG);
		this.carry.set(this._check({ ...carry, yFree: y }, { ...carry.piece, y }, false));
	}

	/** Puts the carried piece down. With `again` a new piece leaves a copy of itself on the cursor. */
	drop(again = false): boolean {
		const carry = this.carry();
		const project = this.project();
		if (!carry || !project) return false;
		if (!carry.valid) {
			this.fail(`Сюди не можна: ${carry.reason}`);
			return false;
		}

		if (carry.from !== null) {
			const ok = this.apply(replacePiece(project, carry.from, carry.piece, this.sizeOf), carry.from);
			if (ok) this.carry.set(null);
			return ok;
		}

		const ok = this.apply(addPiece(project, carry.piece, this.sizeOf), null);
		if (!ok) return false;
		if (again) {
			// Shift: one more of the same stays on the cursor, as in The Sims
			this.carry.set({
				...carry,
				valid: false,
				reason: 'Тут уже стоять інші меблі.',
				lastValid: null,
			});
			this.say(`«${carry.piece.title}» поставлено. Тримайте Shift, щоб ставити ще такі самі; Esc закінчує.`);
		} else {
			this.carry.set(null);
			this.say(`«${carry.piece.title}» поставлено. Клацніть меблі, щоб змінити їх.`);
		}
		return true;
	}

	// ------------------------------------------------------------------ placed pieces

	select(index: number | null): void {
		if (this.selection() === index) return;
		this.selection.set(index);
		const piece = index === null ? null : this.project()?.furniture[index];
		if (piece) {
			this.say(`Вибрано «${piece.title}». Клацніть, щоб перемістити; права кнопка миші й рух убік повертають.`);
		}
	}

	/** Turns the carried or the selected piece by `degrees`. */
	rotate(degrees: number): void {
		const carry = this.carry();
		if (carry) {
			const piece = { ...carry.piece, angle: repeat360(carry.piece.angle + degrees) };
			this.carry.set(this._check({ ...carry, manualTurn: true }, piece, false));
			return;
		}
		const index = this.selection();
		const project = this.project();
		const piece = this.selected();
		if (index !== null && project && piece) this.apply(turnPiece(project, index, piece.angle + degrees, this.sizeOf));
	}

	setAngle(angle: number): void {
		const index = this.selection();
		const project = this.project();
		if (index === null || !project) return;
		if (!Number.isFinite(angle)) {
			this.fail('Введіть кут числом.');
			return;
		}
		this.apply(turnPiece(project, index, angle, this.sizeOf));
	}

	setHeight(y: number): void {
		const index = this.selection();
		const project = this.project();
		if (index === null || !project) return;
		if (!Number.isFinite(y)) {
			this.fail('Введіть висоту числом.');
			return;
		}
		this.apply(setPieceHeight(project, index, y, this.sizeOf));
	}

	/** Lifts the carried or selected piece by a step (a cabinet hangs on a wall), 0 to 2.5 m above the floor. */
	lift(delta: number): void {
		if (this.carry()) {
			this.stepCarryHeight(delta);
			return;
		}
		const index = this.selection();
		const project = this.project();
		if (index !== null && project) this.apply(liftPiece(project, index, delta, this.sizeOf));
	}

	hang(): void {
		const index = this.selection();
		const project = this.project();
		if (index !== null && project) this.apply(toggleHang(project, index, this.sizeOf));
	}

	/** Deletes the selected piece (a carried placed piece too; a new one on the cursor is just dropped). */
	remove(): void {
		const project = this.project();
		const carry = this.carry();
		if (carry && carry.from === null) {
			this.cancelCarry();
			return;
		}
		const index = carry?.from ?? this.selection();
		if (index === null || !project) return;
		this.carry.set(null);
		this.apply(deletePiece(project, index), null);
	}

	removeAll(): void {
		const project = this.project();
		if (!project) return;
		this.cancelCarry(false);
		this.apply(clearFurniture(project), null);
	}

	// ------------------------------------------------------------------ turning by dragging: one undo step per drag

	beginDrag(): void {
		this._dragStart = this.project();
		this._dragChanged = false;
	}

	/** While dragging: the piece turned to `angle`, if it may stand so (else it stays at the last good angle). */
	turnDragTo(index: number, angle: number): void {
		const project = this.project();
		const start = this._dragStart;
		const piece = project?.furniture[index];
		if (!project || !start || !piece) return;
		const turned = normalizePiece({ ...piece, angle });
		if (standIssue(project, turned, index, this.sizeOf)) return;
		if (!this._dragChanged) {
			this._history.push(start);
			this.historyVersion.update((v) => v + 1);
			this._dragChanged = true;
		}
		const furniture = project.furniture.slice();
		furniture[index] = turned;
		this._commit({ ...project, furniture });
	}

	endDrag(): void {
		const index = this.selection();
		const piece = this.selected();
		if (this._dragChanged && index !== null && piece) this.say(`Кут: ${Math.round(piece.angle)}°.`);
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
		this.carry.set(null);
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
		this.carry.set(null);
		this.historyVersion.update((v) => v + 1);
		this.selection.set(null);
		this._commit(next);
		this.say('Повернуто.');
	}

	/** Forget the history and the selection (another project or floor was opened). */
	reset(): void {
		this._history.clear();
		this.historyVersion.update((v) => v + 1);
		this.selection.set(null);
		this.hover.set(null);
		this.carry.set(null);
		this._placeToken++;
		this.loading.set('');
		this.say('');
	}
}
