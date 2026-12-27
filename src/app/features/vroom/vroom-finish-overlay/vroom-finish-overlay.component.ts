import { Component, DestroyRef, effect, inject, input } from '@angular/core';
import { VroomFinishEditor } from '../vroom-finish-editor';
import { VroomRenderer } from '../vroom-renderer';

/** How far the pointer may move between press and release for it to count as a click (not a camera drag). */
const CLICK_SLOP = 6;

/**
 * The picking side of the finishes editor: a click on a room (floor or ceiling) or on a wall chooses it, and the
 * chosen room or wall is highlighted in the viewer. It has no markup of its own: it listens on the viewer canvas
 * without taking the pointer, so dragging still moves the camera.
 */
@Component({
	selector: 'app-vroom-finish-overlay',
	template: '',
	styles: ':host { display: none; }',
})
export class VroomFinishOverlayComponent {
	readonly editor = input.required<VroomFinishEditor>();
	readonly renderer = input<VroomRenderer | null>(null);

	constructor() {
		// pointer: press and release close together = a click
		effect((onCleanup) => {
			const renderer = this.renderer();
			if (!renderer) return;
			const target = renderer.domElement;
			let press: { x: number; y: number } | null = null;
			const down = (event: PointerEvent) => {
				press = event.button === 0 ? { x: event.clientX, y: event.clientY } : null;
			};
			const up = (event: PointerEvent) => {
				if (!press || event.button !== 0) return;
				const moved = Math.hypot(event.clientX - press.x, event.clientY - press.y);
				press = null;
				if (moved <= CLICK_SLOP) this._click(renderer, event.clientX, event.clientY);
			};
			target.addEventListener('pointerdown', down);
			target.addEventListener('pointerup', up);
			onCleanup(() => {
				target.removeEventListener('pointerdown', down);
				target.removeEventListener('pointerup', up);
			});
		});

		// the highlight of the choice; the ceilings come with the checkbox, and show through on the ceiling tab
		effect(() => {
			const renderer = this.renderer();
			if (!renderer) return;
			const ed = this.editor();
			ed.project();
			renderer.setFinishSelection(ed.selection());
		});
		effect(() => {
			const renderer = this.renderer();
			if (!renderer) return;
			const ed = this.editor();
			const ceilingTab = ed.surface() === 'ceiling';
			renderer.setShowCeiling(ed.showCeiling() || ceilingTab, ceilingTab);
		});

		inject(DestroyRef).onDestroy(() => {
			const renderer = this.renderer();
			renderer?.setFinishSelection(null);
			renderer?.setShowCeiling(false);
		});
	}

	private _click(renderer: VroomRenderer, clientX: number, clientY: number): void {
		const ed = this.editor();
		const surface = ed.surface();
		if (surface === 'wall') {
			const hit = renderer.pickWallAt(clientX, clientY);
			if (hit && ed.selectWallAt(hit.point, hit.normal)) return;
			// the plan view looks straight down: take the wall face nearest to the ground point
			const ground = renderer.planPointAt(clientX, clientY);
			if (ground) ed.selectNearestWall(ground);
			return;
		}
		const point = renderer.planPointAt(clientX, clientY, surface === 'ceiling' ? ed.ceilingHeight() : 0);
		if (point) ed.selectRoomAt(point);
	}
}
