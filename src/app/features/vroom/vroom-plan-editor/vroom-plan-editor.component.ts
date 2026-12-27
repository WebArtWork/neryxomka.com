import { Component, DestroyRef, computed, effect, inject, input, signal } from '@angular/core';
import { Vec2, contourPoints, distance, distanceToSegment, doorLeafDir, openingSpan } from '../vroom-geometry';
import { VroomRenderer } from '../vroom-renderer';
import { rulerAt } from '../vroom-ruler';
import { VroomWallsEditor } from '../vroom-walls-editor';
import {
	WallKind,
	addInner,
	addRoom,
	moveCorner,
	moveInnerEnd,
	moveRoom,
	opsOf,
	pickWall,
	placeOpening,
	snapPoint,
	snapWallPoint,
	tryPlacement,
	wallCount,
	wallLine,
	deleteInner,
	deleteOpening,
	deleteRoom,
	deleteWall,
} from '../vroom-walls';

interface Pt {
	x: number;
	y: number;
}

interface Seg {
	a: Pt;
	b: Pt;
	selected: boolean;
}

interface Label {
	x: number;
	y: number;
	text: string;
	selected: boolean;
}

interface OpeningMark {
	a: Pt;
	b: Pt;
	window: boolean;
	selected: boolean;
	/** door: the leaf and its swing arc as an SVG path */
	swing: string;
}

interface RoomMark {
	x: number;
	y: number;
	w: number;
	name: string;
	selected: boolean;
}

interface RulerLine {
	a: Pt;
	b: Pt;
	ticks: { a: Pt; b: Pt }[];
	x: number;
	y: number;
	text: string;
}

type Drag =
	| { type: 'corner'; index: number }
	| { type: 'inner-end'; index: number; end: 0 | 1 }
	| { type: 'room'; index: number; offset: Vec2 }
	| { type: 'draw'; start: Vec2 }
	| null;

const CORNER_PICK = 14;
const WALL_PICK = 10;
const OPENING_PICK = 12;

/**
 * The walls editor on the 2D plan (Plan2D.cs, Inner.cs, Openings.cs, Rooms.cs of VRoom): an SVG over the
 * viewer canvas with wall lines, sizes, handles, doors, windows and room names, and the pointer editing.
 * It takes a pointer press only when it hits something it edits or a tool is on; any other press goes on
 * to the camera (pan and zoom).
 */
@Component({
	selector: 'app-vroom-plan-editor',
	templateUrl: './vroom-plan-editor.component.html',
	styleUrl: './vroom-plan-editor.component.scss',
})
export class VroomPlanEditorComponent {
	readonly editor = input.required<VroomWallsEditor>();
	readonly renderer = input<VroomRenderer | null>(null);

	private readonly _tick = signal(0);
	private readonly _hover = signal<Vec2 | null>(null);
	private readonly _drawEnd = signal<{ point: Vec2; kind: number } | null>(null);
	private _drag: Drag = null;

	readonly shapes = computed(() => {
		this._tick();
		const renderer = this.renderer();
		const editor = this.editor();
		const project = editor.project();
		if (!renderer || !project) return null;

		const stage = editor.stage();
		const sel = editor.selection();
		const sp = (p: Vec2): Pt => renderer.screenOf(p);
		const pts = contourPoints(project);
		const screenPts = pts.map(sp);
		const center = screenPts.reduce((c, p) => ({ x: c.x + p.x / screenPts.length, y: c.y + p.y / screenPts.length }), {
			x: 0,
			y: 0,
		});

		const exterior: Seg[] = [];
		const exteriorLabels: Label[] = [];
		project.walls.forEach((_, i) => {
			const a = screenPts[i];
			const b = screenPts[i + 1];
			const selected = sel?.type === 'wall' && sel.index === i;
			exterior.push({ a, b, selected });
			const len = distance(pts[i], pts[i + 1]);
			if (stage === 'outer' && (selected || Math.hypot(b.x - a.x, b.y - a.y) > 46)) {
				exteriorLabels.push({ ...labelAt(a, b, center, 22), text: `${len.toFixed(2)} м`, selected });
			}
		});

		const inner: Seg[] = [];
		const innerLabels: Label[] = [];
		const innerEnds: Pt[] = [];
		project.inner.forEach((w, i) => {
			const a = sp({ x: w.x1, z: w.z1 });
			const b = sp({ x: w.x2, z: w.z2 });
			const selected = sel?.type === 'inner' && sel.index === i;
			inner.push({ a, b, selected });
			if (stage === 'inner') {
				innerEnds.push(a, b);
				if (selected || Math.hypot(b.x - a.x, b.y - a.y) > 46) {
					const len = Math.hypot(w.x2 - w.x1, w.z2 - w.z1);
					innerLabels.push({ ...labelAt(a, b, null, 16), text: len.toFixed(2), selected });
				}
			}
		});

		const openings: OpeningMark[] = [];
		for (const kind of [1, 2] as WallKind[]) {
			for (let i = 0; i < wallCount(project, kind); i++) {
				const [wa, wb] = wallLine(project, kind, i);
				opsOf(project, kind, i).forEach((op, k) => {
					const selected = sel?.type === 'opening' && sel.kind === kind && sel.wall === i && sel.index === k;
					const [p0, p1] = openingSpan(wa, wb, op);
					openings.push({
						a: sp(p0),
						b: sp(p1),
						window: op.window,
						selected,
						swing: op.window ? '' : swingPath(sp, wa, wb, p0, p1, op),
					});
				});
			}
		}

		const rooms: RoomMark[] = project.rooms.map((r, i) => {
			const c = sp({ x: r.x, z: r.z });
			return {
				x: c.x,
				y: c.y,
				w: Math.max(44, r.name.length * 7.4 + 18),
				name: r.name,
				selected: sel?.type === 'room' && sel.index === i,
			};
		});

		const corners = stage === 'outer' ? screenPts.slice(0, project.closed ? pts.length - 1 : pts.length) : [];

		// ghosts: the interior wall being drawn, the opening a click would place, the snap point
		let drawLine: Seg | null = null;
		let snapMark: (Pt & { kind: number }) | null = null;
		const drawEnd = this._drawEnd();
		const drag = this._drag;
		if (drag?.type === 'draw' && drawEnd) {
			drawLine = { a: sp(drag.start), b: sp(drawEnd.point), selected: false };
			snapMark = { ...sp(drawEnd.point), kind: drawEnd.kind };
		} else if (editor.tool() === 'draw' && this._hover()) {
			const s = snapWallPoint(project, this._hover()!, null, -1, this._tol(this._hover()!));
			snapMark = { ...sp(s.point), kind: s.kind };
		}

		// the ruler: the way to the nearest walls while the place of a new wall is chosen, the length while drawing
		const ruler: RulerLine[] = [];
		const toLine = (a: Vec2, b: Vec2, ticks: [Vec2, Vec2][], length: number): RulerLine => {
			const sa = sp(a);
			const sb = sp(b);
			return {
				a: sa,
				b: sb,
				ticks: ticks.map(([p, q]) => ({ a: sp(p), b: sp(q) })),
				x: (sa.x + sb.x) / 2,
				y: (sa.y + sb.y) / 2,
				text: `${length.toFixed(2)} м`,
			};
		};
		if (drag?.type === 'draw' && drawEnd) {
			const length = Math.hypot(drawEnd.point.x - drag.start.x, drawEnd.point.z - drag.start.z);
			const line = toLine(drag.start, drawEnd.point, [], length);
			ruler.push({ ...line, a: line.a, b: line.b, y: line.y - 26, text: `Стіна: ${line.text}` });
		} else if (editor.tool() === 'draw' && this._hover() && stage === 'inner') {
			const s = snapWallPoint(project, this._hover()!, null, -1, this._tol(this._hover()!));
			for (const mark of rulerAt(project, s.point)) ruler.push(toLine(mark.a, mark.b, mark.ticks, mark.length));
		}

		let ghost: (OpeningMark & { ok: boolean }) | null = null;
		const tool = editor.tool();
		const hover = this._hover();
		if ((tool === 'door' || tool === 'window') && hover) {
			const hit = pickWall(project, hover, (WALL_PICK * 1.6) / renderer.pixelsPerMetre(hover));
			if (hit) {
				const tpl = tool === 'window' ? editor.window() : editor.door();
				const placed = tryPlacement(project, hit.kind, hit.index, hit.t, tpl);
				const op =
					'op' in placed
						? placed.op
						: { ...tpl, pos: hit.t, width: Math.max(0.3, tpl.width), closed: false };
				const [wa, wb] = wallLine(project, hit.kind, hit.index);
				const [p0, p1] = openingSpan(wa, wb, op);
				ghost = {
					a: sp(p0),
					b: sp(p1),
					window: op.window,
					selected: false,
					swing: op.window ? '' : swingPath(sp, wa, wb, p0, p1, op),
					ok: 'op' in placed,
				};
			}
		}

		return {
			exterior,
			exteriorLabels,
			inner,
			innerLabels,
			innerEnds,
			openings,
			rooms,
			corners,
			drawLine,
			ruler,
			snapMark,
			ghost,
			stage,
			roomsEditable: stage === 'inner',
		};
	});

	constructor() {
		const destroy = inject(DestroyRef);

		effect((onCleanup) => {
			const renderer = this.renderer();
			if (!renderer) return;
			renderer.setShowLabels(false);
			const off = renderer.onViewChange(() => this._tick.update((v) => v + 1));
			const host = renderer.domElement.parentElement ?? renderer.domElement;
			const down = (e: PointerEvent) => this._down(e);
			const hover = (e: PointerEvent) => {
				if (!this._drag) this._hover.set(this._plan(e));
			};
			const leave = () => this._hover.set(null);
			host.addEventListener('pointerdown', down, { capture: true });
			host.addEventListener('pointermove', hover);
			host.addEventListener('pointerleave', leave);
			onCleanup(() => {
				off();
				renderer.setShowLabels(true);
				host.removeEventListener('pointerdown', down, { capture: true });
				host.removeEventListener('pointermove', hover);
				host.removeEventListener('pointerleave', leave);
			});
		});

		const key = (e: KeyboardEvent) => this._key(e);
		document.addEventListener('keydown', key);
		destroy.onDestroy(() => {
			document.removeEventListener('keydown', key);
			this._stopDrag();
		});
	}

	// ------------------------------------------------------------------ pointer

	private _plan(e: PointerEvent): Vec2 | null {
		return this.renderer()?.planPointAt(e.clientX, e.clientY) ?? null;
	}

	private _screen(e: PointerEvent): Pt {
		const rect = this.renderer()!.domElement.getBoundingClientRect();
		return { x: e.clientX - rect.left, y: e.clientY - rect.top };
	}

	/** Metres of a pick distance near a point (14 screen pixels by default). */
	private _tol(p: Vec2, pixels = CORNER_PICK): number {
		return pixels / (this.renderer()?.pixelsPerMetre(p) ?? 40);
	}

	private _down(e: PointerEvent): void {
		if (e.button !== 0 || !e.isPrimary) return;
		const renderer = this.renderer();
		const editor = this.editor();
		const project = editor.project();
		const pt = this._plan(e);
		if (!renderer || !project || !pt) return;

		const m = this._screen(e);
		const sp = (p: Vec2) => renderer.screenOf(p);
		const near = (p: Vec2, px: number) => {
			const s = sp(p);
			return Math.hypot(s.x - m.x, s.y - m.y) <= px;
		};
		const onSeg = (a: Vec2, b: Vec2, px: number) => {
			const sa = sp(a);
			const sb = sp(b);
			return distanceToSegment({ x: m.x, z: m.y }, { x: sa.x, z: sa.y }, { x: sb.x, z: sb.y }) <= px;
		};
		const consume = () => {
			e.preventDefault();
			e.stopPropagation();
		};
		const stage = editor.stage();
		const tool = editor.tool();

		if (stage === 'outer') {
			const pts = contourPoints(project);
			const count = project.walls.length === 0 ? 0 : project.closed ? pts.length - 1 : pts.length;
			for (let j = 0; j < count; j++) {
				if (near(pts[j], CORNER_PICK)) {
					consume();
					editor.selection.set(null);
					editor.beginDrag();
					this._startDrag({ type: 'corner', index: j });
					return;
				}
			}
			let best = WALL_PICK;
			let wall = -1;
			for (let i = 0; i < project.walls.length; i++) {
				const sa = sp(pts[i]);
				const sb = sp(pts[i + 1]);
				const d = distanceToSegment({ x: m.x, z: m.y }, { x: sa.x, z: sa.y }, { x: sb.x, z: sb.y });
				if (d < best) {
					best = d;
					wall = i;
				}
			}
			if (wall >= 0) {
				consume();
				editor.selection.set({ type: 'wall', index: wall });
				return;
			}
			editor.selection.set(null);
			return;
		}

		if (stage === 'inner') {
			if (tool === 'draw') {
				consume();
				const start = snapWallPoint(project, pt, null, -1, this._tol(pt));
				this._drawEnd.set(start);
				this._startDrag({ type: 'draw', start: start.point });
				return;
			}
			if (tool === 'room') {
				consume();
				const at = snapPoint(pt);
				if (editor.apply(addRoom(project, at, 'Кімната'), { type: 'room', index: project.rooms.length })) {
					editor.tool.set('none');
					editor.say('Назву додано: впиши її праворуч.');
				}
				return;
			}
			const roomIndex = project.rooms.findIndex((r) => {
				const c = sp({ x: r.x, z: r.z });
				const w = Math.max(44, r.name.length * 7.4 + 18);
				return Math.abs(m.x - c.x) <= w / 2 && Math.abs(m.y - c.y) <= 13;
			});
			if (roomIndex >= 0) {
				consume();
				const r = project.rooms[roomIndex];
				editor.selection.set({ type: 'room', index: roomIndex });
				editor.beginDrag();
				this._startDrag({ type: 'room', index: roomIndex, offset: { x: r.x - pt.x, z: r.z - pt.z } });
				return;
			}
			for (let i = 0; i < project.inner.length; i++) {
				const w = project.inner[i];
				for (const end of [0, 1] as const) {
					const p = end === 0 ? { x: w.x1, z: w.z1 } : { x: w.x2, z: w.z2 };
					if (near(p, CORNER_PICK)) {
						consume();
						editor.selection.set({ type: 'inner', index: i });
						editor.beginDrag();
						this._startDrag({ type: 'inner-end', index: i, end });
						return;
					}
				}
			}
			const hit = project.inner.findIndex((w) => onSeg({ x: w.x1, z: w.z1 }, { x: w.x2, z: w.z2 }, WALL_PICK));
			if (hit >= 0) {
				consume();
				editor.selection.set({ type: 'inner', index: hit });
				return;
			}
			editor.selection.set(null);
			return;
		}

		// openings
		if (tool === 'door' || tool === 'window') {
			consume();
			const hit = pickWall(project, pt, (WALL_PICK * 1.6) / renderer.pixelsPerMetre(pt));
			if (!hit) return;
			const placed = tryPlacement(project, hit.kind, hit.index, hit.t, tool === 'window' ? editor.window() : editor.door());
			if ('error' in placed) {
				editor.fail(placed.error);
				return;
			}
			editor.apply(placeOpening(project, hit.kind, hit.index, placed.op), {
				type: 'opening',
				kind: hit.kind,
				wall: hit.index,
				index: opsOf(project, hit.kind, hit.index).length,
			});
			return;
		}

		let best = OPENING_PICK;
		let found: { kind: WallKind; wall: number; index: number } | null = null;
		for (const kind of [1, 2] as WallKind[]) {
			for (let i = 0; i < wallCount(project, kind); i++) {
				const [wa, wb] = wallLine(project, kind, i);
				opsOf(project, kind, i).forEach((op, k) => {
					const [p0, p1] = openingSpan(wa, wb, op);
					const s0 = sp(p0);
					const s1 = sp(p1);
					const d = distanceToSegment({ x: m.x, z: m.y }, { x: s0.x, z: s0.y }, { x: s1.x, z: s1.y });
					if (d < best) {
						best = d;
						found = { kind, wall: i, index: k };
					}
				});
			}
		}
		if (found) {
			consume();
			editor.selection.set({ type: 'opening', ...(found as { kind: WallKind; wall: number; index: number }) });
			return;
		}
		editor.selection.set(null);
	}

	private readonly _onMove = (e: PointerEvent) => this._move(e);
	private readonly _onUp = () => this._up();

	private _startDrag(drag: Drag): void {
		this._drag = drag;
		window.addEventListener('pointermove', this._onMove);
		window.addEventListener('pointerup', this._onUp);
		window.addEventListener('pointercancel', this._onUp);
		this._tick.update((v) => v + 1);
	}

	private _stopDrag(): void {
		this._drag = null;
		window.removeEventListener('pointermove', this._onMove);
		window.removeEventListener('pointerup', this._onUp);
		window.removeEventListener('pointercancel', this._onUp);
	}

	private _move(e: PointerEvent): void {
		const drag = this._drag;
		const editor = this.editor();
		const project = editor.project();
		const pt = this._plan(e);
		if (!drag || !project || !pt) return;

		switch (drag.type) {
			case 'corner':
				editor.dragTo(moveCorner(project, drag.index, snapPoint(pt)));
				break;
			case 'inner-end': {
				const w = project.inner[drag.index];
				if (!w) return;
				const other = drag.end === 0 ? { x: w.x2, z: w.z2 } : { x: w.x1, z: w.z1 };
				const s = snapWallPoint(project, pt, other, drag.index, this._tol(pt));
				editor.dragTo(moveInnerEnd(project, drag.index, drag.end, s.point));
				break;
			}
			case 'room':
				editor.dragTo(moveRoom(project, drag.index, snapPoint({ x: pt.x + drag.offset.x, z: pt.z + drag.offset.z })));
				break;
			case 'draw':
				this._drawEnd.set(snapWallPoint(project, pt, drag.start, -1, this._tol(pt)));
				this._tick.update((v) => v + 1);
				break;
		}
	}

	private _up(): void {
		const drag = this._drag;
		const editor = this.editor();
		this._stopDrag();
		if (!drag) return;

		if (drag.type === 'draw') {
			const end = this._drawEnd()?.point;
			this._drawEnd.set(null);
			const project = editor.project();
			if (project && end && distance(drag.start, end) >= 0.2) {
				editor.apply(addInner(project, drag.start, end), { type: 'inner', index: project.inner.length });
			}
			this._tick.update((v) => v + 1);
			return;
		}

		editor.endDrag();
	}

	// ------------------------------------------------------------------ keys

	private _key(e: KeyboardEvent): void {
		const target = e.target as HTMLElement | null;
		if (target && (target.closest('input, textarea, select, [contenteditable="true"]') || target.isContentEditable)) return;
		const editor = this.editor();
		const ctrl = e.ctrlKey || e.metaKey;

		if (ctrl && e.key.toLowerCase() === 'z' && !e.shiftKey) {
			e.preventDefault();
			editor.undo();
		} else if (ctrl && (e.key.toLowerCase() === 'y' || (e.key.toLowerCase() === 'z' && e.shiftKey))) {
			e.preventDefault();
			editor.redo();
		} else if (e.key === 'Escape') {
			if (this._drag?.type === 'draw') {
				this._stopDrag();
				this._drawEnd.set(null);
			}
			editor.tool.set('none');
			editor.selection.set(null);
		} else if (e.key === 'Delete') {
			const project = editor.project();
			const sel = editor.selection();
			if (!project || !sel) return;
			e.preventDefault();
			if (sel.type === 'wall') editor.apply(deleteWall(project, sel.index), null);
			else if (sel.type === 'inner') editor.apply(deleteInner(project, sel.index), null);
			else if (sel.type === 'room') editor.apply(deleteRoom(project, sel.index), null);
			else if (sel.type === 'opening') editor.apply(deleteOpening(project, sel.kind, sel.wall, sel.index), null);
		}
	}
}

/** Where to put the size of a wall: off its middle, away from `away` (the contour centre), or to one side. */
function labelAt(a: Pt, b: Pt, away: Pt | null, offset: number): { x: number; y: number } {
	const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
	const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
	let n = { x: -(b.y - a.y) / len, y: (b.x - a.x) / len };
	if (away && (mid.x - away.x) * n.x + (mid.y - away.y) * n.y < 0) n = { x: -n.x, y: -n.y };
	return { x: mid.x + n.x * offset, y: mid.y + n.y * offset };
}

/** A door in the plan: the leaf from the hinge (open or closed) and the quarter circle it sweeps. */
function swingPath(
	sp: (p: Vec2) => Pt,
	wa: Vec2,
	wb: Vec2,
	p0: Vec2,
	p1: Vec2,
	op: { hingeEnd: boolean; swingBack: boolean; closed: boolean; window: boolean; pos: number; width: number; sill: number; height: number },
): string {
	const len = distance(wa, wb) || 1;
	const dir = { x: (wb.x - wa.x) / len, z: (wb.z - wa.z) / len };
	const hinge = op.hingeEnd ? p1 : p0;
	const w = distance(p0, p1);
	const at = (angle: number) => {
		const d = doorLeafDir(op, dir, angle);
		return sp({ x: hinge.x + d.x * w, z: hinge.z + d.z * w });
	};
	const h = sp(hinge);
	const arc: string[] = [];
	for (let i = 0; i <= 12; i++) {
		const q = at((90 * i) / 12);
		arc.push(`${i === 0 ? 'M' : 'L'}${q.x.toFixed(1)},${q.y.toFixed(1)}`);
	}
	const leaf = at(op.closed ? 0 : 90);
	return `${arc.join(' ')} M${h.x.toFixed(1)},${h.y.toFixed(1)} L${leaf.x.toFixed(1)},${leaf.y.toFixed(1)}`;
}
