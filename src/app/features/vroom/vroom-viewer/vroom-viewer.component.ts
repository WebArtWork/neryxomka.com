import {
	Component,
	DestroyRef,
	ElementRef,
	afterNextRender,
	effect,
	inject,
	input,
	output,
	signal,
	untracked,
	viewChild,
} from '@angular/core';
import { VroomFloorVisibility, VroomRenderer, VroomView } from '../vroom-renderer';
import { VroomBuilding } from '../vroom.interface';

/** A canvas that shows a VRoom project in 3D or as a plan. Hands its renderer out for the edit tools. */
@Component({
	selector: 'app-vroom-viewer',
	template: '<div #host class="vroom-viewer"></div>',
	styleUrl: './vroom-viewer.component.scss',
})
export class VroomViewerComponent {
	readonly building = input<VroomBuilding | null>(null);
	/** the floor the edit tools work on */
	readonly floor = input(0);
	readonly floorVisibility = input<VroomFloorVisibility>('all');
	/** walk through the active floor (3D view only) */
	readonly walk = input(false);
	readonly eyeHeight = input(1.7);
	readonly dark = input(false);
	readonly view = input<VroomView>('3d');
	readonly showInfra = input(false);
	/** Changes on every project switch: the camera frames the new project. */
	readonly frameKey = input<string>('');

	readonly ready = output<VroomRenderer>();

	private readonly _host = viewChild.required<ElementRef<HTMLDivElement>>('host');
	private readonly _renderer = signal<VroomRenderer | null>(null);
	private _framedKey: string | null = null;
	private _wasEmpty = false;

	constructor() {
		afterNextRender(() => {
			const renderer = new VroomRenderer(this._host().nativeElement, { dark: this.dark() });
			this._renderer.set(renderer);
			this.ready.emit(renderer);
		});

		inject(DestroyRef).onDestroy(() => this._renderer()?.dispose());

		effect(() => {
			const renderer = this._renderer();
			const building = this.building();
			if (!renderer || !building) return;
			const index = Math.min(this.floor(), building.floors.length - 1);
			const project = building.floors[index];
			const key = `${this.frameKey()}#${index}`;
			const empty = !project.walls.length && !project.inner.length;
			// frame a new project or floor, and a floor that just got its first walls
			const fit = this._framedKey !== key || (this._wasEmpty && !empty);
			this._framedKey = key;
			this._wasEmpty = empty;
			renderer.setBuilding(building, index, fit);
		});

		effect(() => this._renderer()?.setDark(this.dark()));
		effect(() => this._renderer()?.setFloorVisibility(this.floorVisibility()));
		effect(() => {
			const renderer = this._renderer();
			if (!renderer || !this.building()) return;
			if (this.walk()) renderer.startWalk(untracked(() => this.eyeHeight()));
			else renderer.stopWalk();
		});
		effect(() => this._renderer()?.setWalkEye(this.eyeHeight()));
		effect(() => this._renderer()?.setShowInfra(this.showInfra()));
		effect(() => {
			const renderer = this._renderer();
			const view = this.view();
			if (renderer && renderer.view !== view) renderer.setView(view);
		});
	}
}
