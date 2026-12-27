import { Component, DestroyRef, computed, effect, inject, input, signal } from '@angular/core';
import { ButtonModule } from '@wawjs/ngx-prime/button';
import { TranslateDirective } from '@wawjs/ngx-translate';
import { Vec2 } from '../vroom-geometry';
import { VroomRenderer } from '../vroom-renderer';
import { VroomInfraEditor } from '../vroom-infra-editor';
import { INFRA_NET_CSS, INFRA_NET_SHORT, INFRA_WARN_TITLES, fmtMetres, infraDef } from '../vroom-infra';
import { itemPose } from '../vroom-infra-plan';

interface Mark {
	id: number;
	x: number;
	y: number;
	selected: boolean;
	warned: boolean;
	color: string;
	text: string;
	/** a lamp or a ceiling piece, drawn as a circle */
	round: boolean;
}

const PICK = 18;

/**
 * The networks editor on the canvas (InfraEdit.cs, InfraGUI): square marks over the pieces of the chosen
 * section in the plan and in 3D, picking and dragging them along the walls, putting a new piece where the
 * pointer clicks, and the warning card (EditorShell.Warning.cs). It takes a pointer press only when it hits a
 * mark or a piece is being added; any other press goes on to the camera.
 */
@Component({
	selector: 'app-vroom-infra-overlay',
	imports: [ButtonModule, TranslateDirective],
	templateUrl: './vroom-infra-overlay.component.html',
	styleUrl: './vroom-infra-overlay.component.scss',
})
export class VroomInfraOverlayComponent {
	readonly editor = input.required<VroomInfraEditor>();
	readonly renderer = input<VroomRenderer | null>(null);

	readonly colors = INFRA_NET_CSS;
	readonly badges = INFRA_NET_SHORT;
	readonly titles = INFRA_WARN_TITLES;

	private readonly _tick = signal(0);
	private _dragging = false;

	readonly marks = computed<Mark[]>(() => {
		this._tick();
		const renderer = this.renderer();
		const editor = this.editor();
		const net = editor.net();
		if (!renderer || !editor.visible()[net]) return [];
		const plan = editor.plan();
		const selected = editor.selection();
		const warned = new Set(editor.warnings().map((w) => w.item));
		const rect = renderer.domElement.getBoundingClientRect();
		const marks: Mark[] = [];
		for (const item of editor.items()) {
			if (item.net !== net) continue;
			const { p } = itemPose(plan, item);
			const s = renderer.screenOf(p, item.h);
			if (s.z > 1 || s.x < -20 || s.y < -20 || s.x > rect.width + 20 || s.y > rect.height + 20) continue;
			const isSelected = item.id === selected;
			marks.push({
				id: item.id,
				x: s.x,
				y: s.y,
				selected: isSelected,
				warned: warned.has(item.id),
				color: INFRA_NET_CSS[item.net],
				text: isSelected ? `${infraDef(item.kind).label}, ${fmtMetres(item.h)}` : '',
				round: item.kind === 'lamp' || item.kind === 'vent',
			});
		}
		return marks;
	});

	constructor() {
		const destroy = inject(DestroyRef);

		effect((onCleanup) => {
			const renderer = this.renderer();
			if (!renderer) return;
			const off = renderer.onViewChange(() => this._tick.update((v) => v + 1));
			const host = renderer.domElement.parentElement ?? renderer.domElement;
			const down = (e: PointerEvent) => this._down(e);
			host.addEventListener('pointerdown', down, { capture: true });
			onCleanup(() => {
				off();
				host.removeEventListener('pointerdown', down, { capture: true });
			});
		});

		// the renderer draws only the networks that are switched on, and rings the chosen and the faulty pieces
		effect((onCleanup) => {
			const renderer = this.renderer();
			if (!renderer) return;
			renderer.setInfraNetworks(this.editor().visible());
			onCleanup(() => renderer.setInfraNetworks([true, true, true, true, true]));
		});
		effect((onCleanup) => {
			const renderer = this.renderer();
			if (!renderer) return;
			const warned = this.editor().warnings().map((w) => w.item).filter((id) => id >= 0);
			renderer.setInfraSelection(this.editor().selection(), warned);
			onCleanup(() => renderer.setInfraSelection(null, []));
		});
		// a change of the project is a change of the marks
		effect(() => {
			this.editor().items();
			this._tick.update((v) => v + 1);
		});

		const key = (e: KeyboardEvent) => this._key(e);
		document.addEventListener('keydown', key);
		destroy.onDestroy(() => {
			document.removeEventListener('keydown', key);
			this._stopDrag();
		});
	}

	// ------------------------------------------------------------------ pointer

	private _down(e: PointerEvent): void {
		if (e.button !== 0 || !e.isPrimary) return;
		const renderer = this.renderer();
		const editor = this.editor();
		if (!renderer || editor.pending()) return;
		const consume = () => {
			e.preventDefault();
			e.stopPropagation();
		};

		const kind = editor.adding();
		if (kind) {
			consume();
			const at = renderer.planPointAt(e.clientX, e.clientY, infraDef(kind).h);
			if (at) editor.addAt(at);
			return;
		}

		const rect = renderer.domElement.getBoundingClientRect();
		const mx = e.clientX - rect.left;
		const my = e.clientY - rect.top;
		let best = PICK;
		let hit: number | null = null;
		for (const mark of this.marks()) {
			const d = Math.hypot(mark.x - mx, mark.y - my);
			if (d < best) {
				best = d;
				hit = mark.id;
			}
		}
		if (hit === null && renderer.view === '3d') {
			const id = renderer.pickInfra(e.clientX, e.clientY);
			const item = id === null ? null : editor.items().find((i) => i.id === id);
			if (item && item.net === editor.net() && editor.visible()[item.net]) hit = item.id;
		}

		if (hit !== null) {
			consume();
			editor.beginDrag(hit);
			this._startDrag();
		} else if (editor.selection() !== null) {
			editor.select(null);
		}
	}

	private readonly _onMove = (e: PointerEvent) => this._move(e);
	private readonly _onUp = () => this._up();

	private _startDrag(): void {
		this._dragging = true;
		window.addEventListener('pointermove', this._onMove);
		window.addEventListener('pointerup', this._onUp);
		window.addEventListener('pointercancel', this._onUp);
	}

	private _stopDrag(): void {
		this._dragging = false;
		window.removeEventListener('pointermove', this._onMove);
		window.removeEventListener('pointerup', this._onUp);
		window.removeEventListener('pointercancel', this._onUp);
	}

	private _move(e: PointerEvent): void {
		const renderer = this.renderer();
		const editor = this.editor();
		const item = editor.selected();
		if (!renderer || !item || !this._dragging) return;
		const at: Vec2 | null = renderer.planPointAt(e.clientX, e.clientY, item.h);
		if (at) editor.dragTo(at);
	}

	private _up(): void {
		this._stopDrag();
		this.editor().endDrag();
	}

	// ------------------------------------------------------------------ keys

	private _key(e: KeyboardEvent): void {
		const target = e.target as HTMLElement | null;
		if (target && (target.closest('input, textarea, select, [contenteditable="true"]') || target.isContentEditable)) return;
		const editor = this.editor();
		const ctrl = e.ctrlKey || e.metaKey;

		if (editor.pending()) {
			if (e.key === 'Escape') {
				e.preventDefault();
				editor.revert();
			} else if (e.key === 'Enter') {
				e.preventDefault();
				editor.keep();
			}
			return;
		}

		if (ctrl && e.key.toLowerCase() === 'z' && !e.shiftKey) {
			e.preventDefault();
			editor.undo();
		} else if (ctrl && (e.key.toLowerCase() === 'y' || (e.key.toLowerCase() === 'z' && e.shiftKey))) {
			e.preventDefault();
			editor.redo();
		} else if (e.key === 'Escape') {
			editor.cancel();
		} else if ((e.key === 'Delete' || e.key === 'Backspace') && editor.selection() !== null) {
			e.preventDefault();
			editor.deleteSelected();
		}
	}
}
