import { computed, signal } from '@angular/core';
import { Vec2 } from './vroom-geometry';
import { VroomInfraItem, VroomProject } from './vroom.interface';
import { autoInfrastructure, effectiveInfra, syncInfra } from './vroom-infra-auto';
import {
	DEFAULT_WARNING_HINT,
	ITEM_MAX_HEIGHT,
	ITEM_MIN_HEIGHT,
	InfraWarning,
	checkInfra,
	cloneInfraItem,
	infraDef,
	nextInfraId,
	newInfraItem,
} from './vroom-infra';
import { analyzePlan, InfraPlan, planMatches3A, planSignature, roomLabel, roomOfItem } from './vroom-infra-plan';
import { cloneProject } from './vroom-walls';

/** A piece that broke a rule right after a change: the card waits for "keep" or "go back". */
export interface InfraPending {
	item: number;
	net: number;
	text: string;
	hint: string;
}

const HISTORY_LIMIT = 100;

/** Undo and redo of whole projects, like VroomHistory, plus taking the last step back out (a reverted change). */
class InfraHistory {
	private _undo: string[] = [];
	private _redo: string[] = [];

	get canUndo(): boolean {
		return this._undo.length > 0;
	}

	get canRedo(): boolean {
		return this._redo.length > 0;
	}

	push(project: VroomProject): void {
		this._undo.push(JSON.stringify(project));
		if (this._undo.length > HISTORY_LIMIT) this._undo.shift();
		this._redo = [];
	}

	/** The change that was pushed last is taken back, so it is not a step of the history either. */
	drop(): void {
		this._undo.pop();
	}

	undo(current: VroomProject): VroomProject | null {
		const prev = this._undo.pop();
		if (!prev) return null;
		this._redo.push(JSON.stringify(current));
		return JSON.parse(prev) as VroomProject;
	}

	redo(current: VroomProject): VroomProject | null {
		const next = this._redo.pop();
		if (!next) return null;
		this._undo.push(JSON.stringify(current));
		return JSON.parse(next) as VroomProject;
	}

	clear(): void {
		this._undo = [];
		this._redo = [];
	}
}

/**
 * The project as the person edits it by hand: the ready layout of the 3A plan becomes the person's own pieces,
 * and an empty project starts a hand-made layout. Hand-made layouts are never laid out again by the plan sync.
 */
function toEditable(project: VroomProject): VroomProject {
	const p = cloneProject(project);
	if (project.infraMode !== 1) {
		p.infra = project.infraMode === 0 ? effectiveInfra(project).map(cloneInfraItem) : [];
		p.infraMode = 1;
		p.infraSig = planSignature(p);
	}
	p.infraManual = true;
	return p;
}

/**
 * The state of the networks editor, shared by the overlay (pointer editing) and the side panel (buttons). It
 * does not own the project: it reads it through `project` and hands every change to `commit`, so the page keeps
 * one draft and its dirty flag. A piece that breaks a rule is still placed: a card asks to keep it or go back.
 */
export class VroomInfraEditor {
	/** the section being edited: 0 electrical ... 4 low voltage */
	readonly net = signal(0);
	/** id of the chosen piece */
	readonly selection = signal<number | null>(null);
	/** the kind of a piece that the next click puts on the plan */
	readonly adding = signal<string | null>(null);
	readonly message = signal('');
	readonly error = signal(false);
	/** bumps after every history change, for the undo and redo buttons */
	readonly historyVersion = signal(0);
	/** which networks are drawn */
	readonly visible = signal<boolean[]>([true, true, true, true, true]);
	readonly pending = signal<InfraPending | null>(null);

	readonly items = computed<VroomInfraItem[]>(() => {
		const project = this.project();
		return project ? effectiveInfra(project) : [];
	});
	readonly plan = computed<InfraPlan | null>(() => {
		const project = this.project();
		return project ? analyzePlan(project) : null;
	});
	/** the rules are checked on the pieces of a laid out (and editable) network */
	readonly warnings = computed<InfraWarning[]>(() => {
		const project = this.project();
		const plan = this.plan();
		return project && plan && project.infraMode === 1 ? checkInfra(plan, project.infra) : [];
	});
	readonly selected = computed<VroomInfraItem | null>(() => {
		const id = this.selection();
		return id === null ? null : (this.items().find((i) => i.id === id) ?? null);
	});
	/** the room the chosen piece stands in */
	readonly selectedRoom = computed(() => {
		const item = this.selected();
		const plan = this.plan();
		if (!item || !plan) return '';
		const room = roomOfItem(plan, item);
		return room >= 0 ? roomLabel(plan, room) : 'поза приміщеннями';
	});
	/** the plan is the 3A one: the ready layout can be shown */
	readonly canUseReady = computed(() => {
		const project = this.project();
		return !!project && planMatches3A(project);
	});

	private readonly _history = new InfraHistory();
	private _drag: { id: number; before: VroomProject; work: VroomProject | null; changed: boolean } | null = null;
	private _backup: VroomProject | null = null;

	constructor(
		readonly project: () => VroomProject | null,
		private readonly _commit: (project: VroomProject) => void,
	) {}

	get canUndo(): boolean {
		this.historyVersion();
		return this._history.canUndo;
	}

	get canRedo(): boolean {
		this.historyVersion();
		return this._history.canRedo;
	}

	say(message: string, error = false): void {
		this.message.set(message);
		this.error.set(error);
	}

	// ------------------------------------------------------------------ the whole layout

	/** Lays every network out from the plan. */
	autoLayout(): void {
		const current = this.project();
		if (!current) return;
		const result = autoInfrastructure(current);
		if ('error' in result) {
			this.say(result.error, true);
			return;
		}
		this._push(current);
		this._commit(result.project);
		this.visible.set([true, true, true, true, true]);
		this._clearChoice();
		this.say(result.message);
	}

	clearAll(): void {
		const current = this.project();
		if (!current) return;
		const p = cloneProject(current);
		p.infraMode = 2;
		p.infra = [];
		p.infraSig = '';
		p.infraManual = false;
		this._push(current);
		this._commit(p);
		this._clearChoice();
		this.say('Мережі прибрано.');
	}

	/** Shows the hand-drawn layout of the 3A plan (when the plan is that one). */
	useReady(): void {
		const current = this.project();
		if (!current || !planMatches3A(current)) return;
		const p = cloneProject(current);
		p.infraMode = 0;
		p.infra = [];
		p.infraSig = '';
		p.infraManual = false;
		this._push(current);
		this._commit(p);
		this._clearChoice();
		this.say('Готову схему квартири 3А показано. Клацніть на позначку, щоб змінити її.');
	}

	/** Brings the networks in step with a changed plan (not an undo step). */
	sync(): void {
		const current = this.project();
		if (!current || this._drag) return;
		const next = syncInfra(current);
		if (next) this._commit(next);
	}

	// ------------------------------------------------------------------ choosing

	setNet(net: number): void {
		if (this.net() === net) return;
		this.net.set(net);
		this._clearChoice();
	}

	toggleVisible(net: number): void {
		this.visible.update((v) => v.map((on, i) => (i === net ? !on : on)));
	}

	select(id: number | null): void {
		this.selection.set(id);
		this.adding.set(null);
		if (id !== null) {
			const item = this.items().find((i) => i.id === id);
			if (item) this.net.set(item.net);
		}
	}

	beginAdd(kind: string): void {
		this.adding.set(this.adding() === kind ? null : kind);
		this.selection.set(null);
	}

	cancel(): void {
		this.adding.set(null);
		this.selection.set(null);
	}

	private _clearChoice(): void {
		this.selection.set(null);
		this.adding.set(null);
		this.pending.set(null);
		this._backup = null;
		this._drag = null;
	}

	// ------------------------------------------------------------------ editing a piece

	/** Puts the chosen kind of piece at a point of the plan (it sticks to the nearest wall place). */
	addAt(point: Vec2): void {
		const kind = this.adding();
		const current = this.project();
		if (!kind || !current || this.pending()) return;
		const work = toEditable(current);
		const plan = analyzePlan(work);
		if (!plan) {
			this.say('Спочатку накресліть замкнений контур і стіни квартири.', true);
			return;
		}
		const def = infraDef(kind);
		const item = newInfraItem(nextInfraId(work.infra), kind, point, { x: 0, z: 0 }, def.h, kind === 'radiator' ? 1 : 0);
		snapItem(plan, item, point);
		work.infra = [...work.infra, item];
		this._push(current);
		this._commit(work);
		this.adding.set(null);
		this.selection.set(item.id);
		this.say(`${def.label}: додано.`);
		this._afterChange(item.id, current);
	}

	adjustHeight(delta: number): void {
		const item = this.selected();
		if (item) this.setHeight(item.h + delta);
	}

	setHeight(value: number): void {
		this._editSelected((it) => {
			it.h = Math.min(Math.max(Math.round(value * 100) / 100, ITEM_MIN_HEIGHT), ITEM_MAX_HEIGHT);
		});
	}

	setGang(gang: number): void {
		this._editSelected((it) => {
			if (it.kind === 'socket') it.gang = gang;
		});
	}

	setWidth(width: number): void {
		this._editSelected((it) => {
			if (it.kind === 'radiator') it.w = Math.min(Math.max(Math.round(width * 100) / 100, 0.4), 2.4);
		});
	}

	deleteSelected(): void {
		const id = this.selection();
		const current = this.project();
		if (id === null || !current || this.pending()) return;
		const work = toEditable(current);
		work.infra = work.infra.filter((i) => i.id !== id);
		this._push(current);
		this._commit(work);
		this.selection.set(null);
		this.say('Видалено.');
	}

	private _editSelected(change: (item: VroomInfraItem) => void): void {
		const id = this.selection();
		const current = this.project();
		if (id === null || !current || this.pending()) return;
		const work = toEditable(current);
		const item = work.infra.find((i) => i.id === id);
		if (!item) return;
		change(item);
		this._push(current);
		this._commit(work);
		this._afterChange(id, current);
	}

	// ------------------------------------------------------------------ dragging a piece (one undo step per drag)

	beginDrag(id: number): void {
		const current = this.project();
		if (!current || this.pending()) return;
		this.select(id);
		this._drag = { id, before: current, work: null, changed: false };
	}

	/** The piece follows the pointer, sticking to the walls (a lamp is free). */
	dragTo(point: Vec2): void {
		const drag = this._drag;
		if (!drag) return;
		drag.work ??= toEditable(drag.before);
		const plan = analyzePlan(drag.work);
		const base = drag.work.infra.find((i) => i.id === drag.id);
		if (!plan || !base) return;
		const moved = cloneInfraItem(base);
		snapItem(plan, moved, point);
		if (moved.x === base.x && moved.z === base.z && !drag.changed) return;
		if (!drag.changed) {
			drag.changed = true;
			this._push(drag.before);
		}
		this._commit({ ...drag.work, infra: drag.work.infra.map((i) => (i.id === drag.id ? moved : i)) });
	}

	endDrag(): void {
		const drag = this._drag;
		this._drag = null;
		if (!drag?.changed) return;
		this.say('Переміщено.');
		this._afterChange(drag.id, drag.before);
	}

	get dragging(): boolean {
		return this._drag !== null;
	}

	// ------------------------------------------------------------------ the warning card

	/** After a change: if the piece breaks a rule, a card asks to keep it or go back. */
	private _afterChange(id: number, before: VroomProject): void {
		const project = this.project();
		const plan = project ? analyzePlan(project) : null;
		if (!project || !plan) return;
		const mine = checkInfra(plan, project.infra).filter((w) => w.item === id);
		const item = project.infra.find((i) => i.id === id);
		if (mine.length === 0 || !item) {
			this._backup = null;
			return;
		}
		this._backup = before;
		this.pending.set({ item: id, net: item.net, text: mine[0].text, hint: mine[1]?.text ?? DEFAULT_WARNING_HINT });
	}

	/** "OK (ignore)": the piece stays where it is. */
	keep(): void {
		this._backup = null;
		this.pending.set(null);
	}

	/** "Go back": the change is taken back, and it is not a step of the history either. */
	revert(): void {
		const backup = this._backup;
		this._backup = null;
		this.pending.set(null);
		if (!backup) return;
		this._history.drop();
		this.historyVersion.update((v) => v + 1);
		this._commit(backup);
		this.selection.set(null);
		this.say('Повернуто як було.');
	}

	// ------------------------------------------------------------------ history

	private _push(project: VroomProject): void {
		this._history.push(project);
		this.historyVersion.update((v) => v + 1);
	}

	undo(): void {
		const current = this.project();
		const prev = current ? this._history.undo(current) : null;
		if (!prev) {
			this.say('Більше нічого скасовувати.');
			return;
		}
		this.historyVersion.update((v) => v + 1);
		this._clearChoice();
		this._commit(prev);
		this.say('Скасовано.');
	}

	redo(): void {
		const current = this.project();
		const next = current ? this._history.redo(current) : null;
		if (!next) {
			this.say('Нічого повертати.');
			return;
		}
		this.historyVersion.update((v) => v + 1);
		this._clearChoice();
		this._commit(next);
		this.say('Повернуто.');
	}

	/** Forget the history (another project or floor was opened). */
	reset(): void {
		this._history.clear();
		this.historyVersion.update((v) => v + 1);
		this._clearChoice();
		this.say('');
	}
}

/** A piece on a wall sticks to the nearest place along the walls; a lamp is free (snapped to 5 cm). */
export function snapItem(plan: InfraPlan, it: VroomInfraItem, p: Vec2): void {
	if (infraDef(it.kind).free) {
		it.x = Math.round(p.x * 20) / 20;
		it.z = Math.round(p.z * 20) / 20;
		return;
	}
	let best = Infinity;
	let found: { x: number; z: number; nx: number; nz: number } | null = null;
	for (const room of plan.spots) {
		for (const s of room) {
			const d = (s.p.x - p.x) ** 2 + (s.p.z - p.z) ** 2;
			if (d < best) {
				best = d;
				found = { x: s.p.x, z: s.p.z, nx: s.n.x, nz: s.n.z };
			}
		}
	}
	if (found) Object.assign(it, found);
}
