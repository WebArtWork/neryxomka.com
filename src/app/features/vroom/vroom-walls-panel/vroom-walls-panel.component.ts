import { Component, computed, effect, input, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from '@wawjs/ngx-prime/button';
import { CheckboxModule } from '@wawjs/ngx-prime/checkbox';
import { InputTextModule } from '@wawjs/ngx-prime/inputtext';
import { SelectButtonModule } from '@wawjs/ngx-prime/selectbutton';
import { TranslateDirective } from '@wawjs/ngx-translate';
import { contourGap } from '../vroom-geometry';
import { VroomWallsEditor, WallsStage } from '../vroom-walls-editor';
import {
	addWall,
	clearInner,
	clearOpenings,
	clearWalls,
	closeContour,
	deleteInner,
	deleteOpening,
	deleteRoom,
	deleteWall,
	innerLength,
	loadPlanLayout,
	opsOf,
	removeLastWall,
	renameRoom,
	setDoorFlag,
	updateInner,
	updateOpening,
	updateWall,
	wallHeight,
	wallLength,
} from '../vroom-walls';

/** The typed side of the walls editor: the step, the tools and the numbers of the selected wall or opening. */
@Component({
	selector: 'app-vroom-walls-panel',
	imports: [
		FormsModule,
		ButtonModule,
		CheckboxModule,
		InputTextModule,
		SelectButtonModule,
		TranslateDirective,
	],
	templateUrl: './vroom-walls-panel.component.html',
	styleUrl: './vroom-walls-panel.component.scss',
})
export class VroomWallsPanelComponent {
	readonly editor = input.required<VroomWallsEditor>();

	readonly stages: { label: string; value: WallsStage }[] = [
		{ label: 'Контур', value: 'outer' },
		{ label: 'Стіни й кімнати', value: 'inner' },
		{ label: 'Двері й вікна', value: 'openings' },
	];

	/** the "add a wall" fields */
	add = { width: 6, height: 2.7, angle: 90 };
	/** fields of the selected item */
	wall = { width: 0, height: 0, angle: 0 };
	inner = { length: 0, height: 0, thickness: 0 };
	opening = { pos: 0, width: 0, sill: 0, height: 0 };
	roomName = '';

	readonly project = computed(() => this.editor().project());
	readonly selection = computed(() => this.editor().selection());
	readonly stage = computed(() => this.editor().stage());
	readonly tool = computed(() => this.editor().tool());

	readonly gap = computed(() => {
		const p = this.project();
		return p && p.walls.length && !p.closed ? contourGap(p) : null;
	});

	readonly selectedOpening = computed(() => {
		const sel = this.selection();
		const p = this.project();
		if (sel?.type !== 'opening' || !p) return null;
		const op = opsOf(p, sel.kind, sel.wall)[sel.index];
		return op
			? { op, wallLength: wallLength(p, sel.kind, sel.wall), wallHeight: wallHeight(p, sel.kind, sel.wall) }
			: null;
	});

	constructor() {
		// fill the fields when the selection (or the selected item) changes
		effect(() => {
			const sel = this.selection();
			const p = this.project();
			if (!sel || !p) return;
			untracked(() => {
				if (sel.type === 'wall' && p.walls[sel.index]) {
					const w = p.walls[sel.index];
					this.wall = { width: w.width, height: w.height, angle: w.angle };
				} else if (sel.type === 'inner' && p.inner[sel.index]) {
					const w = p.inner[sel.index];
					this.inner = { length: round2(innerLength(w)), height: w.height, thickness: w.thickness };
				} else if (sel.type === 'room' && p.rooms[sel.index]) {
					this.roomName = p.rooms[sel.index].name;
				} else if (sel.type === 'opening') {
					const op = opsOf(p, sel.kind, sel.wall)[sel.index];
					if (op) this.opening = { pos: op.pos, width: op.width, sill: op.sill, height: op.height };
				}
			});
		});
	}

	// ------------------------------------------------------------------ actions

	private get _p() {
		return this.project()!;
	}

	addWall(): void {
		this.editor().apply(addWall(this._p, this.add.width, this.add.height, this.add.angle));
	}

	removeLast(): void {
		this.editor().apply(removeLastWall(this._p), null);
	}

	close(): void {
		this.editor().apply(closeContour(this._p));
	}

	template(): void {
		this.editor().apply(loadPlanLayout(this._p), null);
	}

	clearWalls(): void {
		this.editor().apply(clearWalls(this._p), null);
	}

	applyWall(index: number): void {
		this.editor().apply(updateWall(this._p, index, this.wall.width, this.wall.height, this.wall.angle));
	}

	deleteWall(index: number): void {
		this.editor().apply(deleteWall(this._p, index), null);
	}

	applyInner(index: number): void {
		this.editor().apply(updateInner(this._p, index, this.inner.length, this.inner.height, this.inner.thickness));
	}

	deleteInner(index: number): void {
		this.editor().apply(deleteInner(this._p, index), null);
	}

	clearInner(): void {
		this.editor().apply(clearInner(this._p), null);
	}

	applyRoom(index: number): void {
		this.editor().apply(renameRoom(this._p, index, this.roomName));
	}

	deleteRoom(index: number): void {
		this.editor().apply(deleteRoom(this._p, index), null);
	}

	applyOpening(): void {
		const sel = this.selection();
		if (sel?.type !== 'opening') return;
		this.editor().apply(updateOpening(this._p, sel.kind, sel.wall, sel.index, this.opening));
	}

	doorFlag(flag: 'closed' | 'hingeEnd' | 'swingBack', value: boolean): void {
		const sel = this.selection();
		if (sel?.type !== 'opening') return;
		this.editor().set(setDoorFlag(this._p, sel.kind, sel.wall, sel.index, flag, value));
	}

	deleteOpening(): void {
		const sel = this.selection();
		if (sel?.type !== 'opening') return;
		this.editor().apply(deleteOpening(this._p, sel.kind, sel.wall, sel.index), null);
	}

	clearOpenings(): void {
		this.editor().apply(clearOpenings(this._p), null);
	}

	patchDoor(patch: Partial<{ width: number; height: number; hingeEnd: boolean; swingBack: boolean }>): void {
		this.editor().door.update((d) => ({ ...d, ...patch }));
	}

	patchWindow(patch: Partial<{ width: number; height: number; sill: number }>): void {
		this.editor().window.update((d) => ({ ...d, ...patch }));
	}
}

const round2 = (v: number): number => Math.round(v * 100) / 100;
