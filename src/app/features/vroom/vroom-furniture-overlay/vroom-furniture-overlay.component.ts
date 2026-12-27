import { Component, DestroyRef, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { VroomFurnitureEditor } from '../vroom-furniture-editor';
import { HUNG_FROM, levelMates } from '../vroom-furniture';
import { Vec2 } from '../vroom-geometry';
import { VroomFurnitureFrame, VroomRenderer } from '../vroom-renderer';

const FRAME_VALID = 0x66d98c;
const FRAME_INVALID = 0xff5959;
const FRAME_SELECTED = 0x9466f5;
const FRAME_HOVER = 0xd9ccff;

/** pixels of pointer travel before a press on a piece turns into a drag */
const DRAG_START = 6;
/** metres of lift per pixel of pointer travel while Ctrl is held */
const LIFT_PER_PIXEL = 0.004;

interface Press {
	button: 0 | 2;
	index: number;
	x: number;
	y: number;
	angle: number;
	/** left button: the piece was picked up by dragging */
	moving: boolean;
	/** right button: dragging turns the piece */
	turning: boolean;
}

interface Pt {
	x: number;
	y: number;
}

/**
 * The furniture editor on the canvas (Furniture.cs of VRoom): the ghost of the piece being placed with a green or red
 * frame, picking placed pieces (hover frame, selection), moving them, turning them by dragging with the right button,
 * and the spirit level for hung pieces. Works in the 3D view and in the plan. It takes a pointer press only when it hits
 * a piece or a piece is on the cursor; any other press goes on to the camera.
 */
@Component({
	selector: 'app-vroom-furniture-overlay',
	templateUrl: './vroom-furniture-overlay.component.html',
	styleUrl: './vroom-furniture-overlay.component.scss',
})
export class VroomFurnitureOverlayComponent {
	readonly editor = input.required<VroomFurnitureEditor>();
	readonly renderer = input<VroomRenderer | null>(null);

	private readonly _tick = signal(0);
	private _press: Press | null = null;
	private _ctrl = false;
	private _lastY: number | null = null;
	private _hoverFrame = 0;
	private _hoverBusy = false;
	private _suppressMenu = false;

	/** the spirit level: a line along the back edge of every hung piece, at its height */
	readonly guides = computed(() => {
		this._tick();
		const editor = this.editor();
		const renderer = this.renderer();
		const project = editor.project();
		editor.boxVersion();
		if (!renderer || !project) return null;

		const carry = editor.carry();
		const index = carry ? carry.from : editor.selection();
		const main = carry ? carry.piece : editor.selected();
		if (!main || main.y < HUNG_FROM) return null;

		const sp = (p: Vec2, y: number): Pt => renderer.screenOf(p, y);
		const edge = (piece: { x: number; z: number; angle: number; url: string; y: number }) => {
			const box = editor.boxOf(piece.url);
			const half = box.w / 2 + 0.8;
			const c = Math.cos((piece.angle * Math.PI) / 180);
			const s = Math.sin((piece.angle * Math.PI) / 180);
			const at = (lx: number): Vec2 => ({
				x: piece.x + lx * c + (-box.d / 2) * s,
				z: piece.z - lx * s + (-box.d / 2) * c,
			});
			return [sp(at(-half), piece.y), sp(at(half), piece.y)] as const;
		};

		const mates = levelMates(project, index, main.y);
		const lines = mates.map((m) => {
			const [a, b] = edge({ ...project.furniture[m.index] });
			return { a, b, same: m.same, main: false };
		});
		const same = mates.some((m) => m.same);
		const [a, b] = edge(main);
		lines.push({ a, b, same, main: true });
		return {
			lines,
			label: { x: (a.x + b.x) / 2, y: Math.min(a.y, b.y) - 8, text: `${main.y.toFixed(2)} м`, same },
		};
	});

	constructor() {
		const destroy = inject(DestroyRef);

		// the viewer's renderer loads the models, so the editor knows their sizes
		effect((onCleanup) => {
			const renderer = this.renderer();
			const editor = this.editor();
			untracked(() => editor.attach(renderer));
			if (!renderer) return;
			onCleanup(() => untracked(() => editor.attach(null)));
		});

		// new furniture on the floor: learn the sizes of its models
		effect(() => {
			const editor = this.editor();
			editor.project();
			untracked(() => editor.ensureBoxes());
		});

		// what the renderer shows: the ghost, the hidden piece being carried, the frames
		effect((onCleanup) => {
			const renderer = this.renderer();
			const editor = this.editor();
			const project = editor.project();
			const carry = editor.carry();
			const selection = editor.selection();
			const hover = editor.hover();
			editor.boxVersion();
			if (!renderer) return;

			const frames: VroomFurnitureFrame[] = [];
			const frame = (piece: { x: number; y: number; z: number; angle: number; url: string }, color: number): void => {
				const box = editor.boxOf(piece.url);
				frames.push({ x: piece.x, y: piece.y, z: piece.z, angle: piece.angle, w: box.w, d: box.d, color });
			};

			if (carry) {
				renderer.setFurnitureGhost(carry.positioned ? carry.piece : null);
				renderer.setHiddenFurniture(carry.from);
				if (carry.positioned) frame(carry.piece, carry.valid ? FRAME_VALID : FRAME_INVALID);
			} else {
				renderer.setFurnitureGhost(null);
				renderer.setHiddenFurniture(null);
				const selected = selection === null ? null : project?.furniture[selection];
				if (selected) frame(selected, FRAME_SELECTED);
				const hovered = hover === null || hover === selection ? null : project?.furniture[hover];
				if (hovered) frame(hovered, FRAME_HOVER);
			}
			renderer.setFurnitureFrames(frames);

			onCleanup(() => {
				renderer.setFurnitureGhost(null);
				renderer.setHiddenFurniture(null);
				renderer.setFurnitureFrames([]);
			});
		});

		// pointer
		effect((onCleanup) => {
			const renderer = this.renderer();
			if (!renderer) return;
			const off = renderer.onViewChange(() => this._tick.update((v) => v + 1));
			const host = renderer.domElement.parentElement ?? renderer.domElement;
			const down = (e: PointerEvent) => this._down(e);
			const move = (e: PointerEvent) => {
				if (!this._press) this._move(e);
			};
			const leave = () => untracked(() => this.editor().hover.set(null));
			const menu = (e: Event) => {
				if (this._suppressMenu) e.preventDefault();
			};
			host.addEventListener('pointerdown', down, { capture: true });
			host.addEventListener('pointermove', move);
			host.addEventListener('pointerleave', leave);
			host.addEventListener('contextmenu', menu);
			onCleanup(() => {
				off();
				host.removeEventListener('pointerdown', down, { capture: true });
				host.removeEventListener('pointermove', move);
				host.removeEventListener('pointerleave', leave);
				host.removeEventListener('contextmenu', menu);
			});
		});

		const keydown = (e: KeyboardEvent) => this._key(e);
		const keyup = (e: KeyboardEvent) => {
			if (e.key === 'Control') {
				this._ctrl = false;
				this._lastY = null;
			}
		};
		document.addEventListener('keydown', keydown);
		document.addEventListener('keyup', keyup);
		destroy.onDestroy(() => {
			document.removeEventListener('keydown', keydown);
			document.removeEventListener('keyup', keyup);
			this._endPress();
			cancelAnimationFrame(this._hoverFrame);
			this.editor().cancelCarry(false);
			this.editor().hover.set(null);
		});
	}

	// ------------------------------------------------------------------ pointer

	/** The floor point under the pointer, at the height of the carried piece. */
	private _floorPoint(e: PointerEvent): Vec2 | null {
		const carry = this.editor().carry();
		return this.renderer()?.planPointAt(e.clientX, e.clientY, carry?.piece.y ?? 0) ?? null;
	}

	private _move(e: PointerEvent): void {
		const editor = this.editor();
		const renderer = this.renderer();
		if (!renderer) return;
		this._ctrl = e.ctrlKey;

		const carry = editor.carry();
		if (carry) {
			if (e.ctrlKey) {
				// Ctrl: the pointer lifts the piece instead of moving it across the floor
				if (this._lastY !== null) editor.liftCarry((this._lastY - e.clientY) * LIFT_PER_PIXEL);
				this._lastY = e.clientY;
				return;
			}
			this._lastY = null;
			const pt = this._floorPoint(e);
			if (pt) editor.moveCarry(pt, e.altKey);
			return;
		}

		// hover: at most once a frame (picking walks the models' triangles)
		if (this._hoverBusy) return;
		this._hoverBusy = true;
		const x = e.clientX;
		const y = e.clientY;
		this._hoverFrame = requestAnimationFrame(() => {
			this._hoverBusy = false;
			if (!this.editor().carry()) this.editor().hover.set(this.renderer()?.pickPiece(x, y) ?? null);
		});
	}

	private _down(e: PointerEvent): void {
		if ((e.button !== 0 && e.button !== 2) || !e.isPrimary) return;
		const editor = this.editor();
		const renderer = this.renderer();
		if (!renderer) return;
		const consume = () => {
			e.preventDefault();
			e.stopPropagation();
		};
		this._suppressMenu = false;
		this._ctrl = e.ctrlKey;

		const carry = editor.carry();
		if (carry) {
			consume();
			if (e.button === 2) {
				this._suppressMenu = true;
				editor.cancelCarry();
				return;
			}
			// a touch has no hover: the piece goes where it is pressed
			const pt = this._floorPoint(e);
			if (pt && !e.ctrlKey) editor.moveCarry(pt, e.altKey);
			editor.drop(e.shiftKey);
			return;
		}

		const index = renderer.pickPiece(e.clientX, e.clientY);
		if (index === null) {
			if (e.button === 0) editor.select(null);
			return;
		}

		consume();
		if (e.button === 2) this._suppressMenu = true;
		editor.select(index);
		const piece = editor.project()?.furniture[index];
		this._press = {
			button: e.button as 0 | 2,
			index,
			x: e.clientX,
			y: e.clientY,
			angle: piece?.angle ?? 0,
			moving: false,
			turning: false,
		};
		window.addEventListener('pointermove', this._onPressMove);
		window.addEventListener('pointerup', this._onPressUp);
		window.addEventListener('pointercancel', this._onPressCancel);
	}

	private readonly _onPressMove = (e: PointerEvent) => {
		const press = this._press;
		const editor = this.editor();
		if (!press) return;
		const dx = e.clientX - press.x;
		const dy = e.clientY - press.y;

		if (press.button === 2) {
			// the right button held on a piece: dragging sideways turns it
			if (!press.turning && Math.abs(dx) > DRAG_START) {
				press.turning = true;
				editor.beginDrag();
			}
			if (press.turning) editor.turnDragTo(press.index, Math.round((press.angle - dx * 0.7) / 5) * 5);
			return;
		}

		// the left button: a drag picks the piece up, a plain click does it on release
		if (!press.moving && Math.hypot(dx, dy) > DRAG_START) {
			press.moving = true;
			editor.beginMove(press.index);
		}
		if (press.moving) this._move(e);
	};

	private readonly _onPressUp = (e: PointerEvent) => {
		const press = this._press;
		const editor = this.editor();
		this._endPress();
		if (!press) return;
		if (press.button === 2) {
			if (press.turning) editor.endDrag();
			return;
		}
		if (press.moving) {
			const pt = this._floorPoint(e);
			if (pt && !e.ctrlKey) editor.moveCarry(pt, e.altKey);
			editor.drop(false);
		} else {
			editor.beginMove(press.index);
		}
	};

	private readonly _onPressCancel = () => {
		const press = this._press;
		this._endPress();
		if (press?.turning) this.editor().endDrag();
		if (press?.moving) this.editor().cancelCarry();
	};

	private _endPress(): void {
		this._press = null;
		window.removeEventListener('pointermove', this._onPressMove);
		window.removeEventListener('pointerup', this._onPressUp);
		window.removeEventListener('pointercancel', this._onPressCancel);
	}

	// ------------------------------------------------------------------ keys

	private _key(e: KeyboardEvent): void {
		const target = e.target as HTMLElement | null;
		if (target && (target.closest('input, textarea, select, [contenteditable="true"]') || target.isContentEditable)) return;
		const editor = this.editor();
		const ctrl = e.ctrlKey || e.metaKey;
		const key = e.key.toLowerCase();
		if (e.key === 'Control') this._ctrl = true;

		if (ctrl && key === 'z' && !e.shiftKey) {
			e.preventDefault();
			editor.undo();
			return;
		}
		if (ctrl && (key === 'y' || (key === 'z' && e.shiftKey))) {
			e.preventDefault();
			editor.redo();
			return;
		}
		if (ctrl) return;

		const active = !!editor.carry() || editor.selection() !== null;

		if (e.key === 'Escape') {
			if (editor.carry()) editor.cancelCarry();
			else editor.select(null);
		} else if (active && (key === 'r' || e.key === '.' || e.key === ',' || key === 'q' || key === 'e')) {
			e.preventDefault();
			const step = e.key === ',' ? -90 : key === 'q' ? -15 : key === 'e' ? 15 : 90;
			editor.rotate(step);
		} else if (active && e.key === 'PageUp') {
			e.preventDefault();
			editor.lift(0.1);
		} else if (active && e.key === 'PageDown') {
			e.preventDefault();
			editor.lift(-0.1);
		} else if (active && e.key === 'Delete') {
			e.preventDefault();
			editor.remove();
		}
	}
}
