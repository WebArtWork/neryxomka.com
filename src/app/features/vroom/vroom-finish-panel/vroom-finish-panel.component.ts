import { Component, computed, input } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from '@wawjs/ngx-prime/button';
import { CheckboxModule } from '@wawjs/ngx-prime/checkbox';
import { SelectButtonModule } from '@wawjs/ngx-prime/selectbutton';
import { TranslateDirective } from '@wawjs/ngx-translate';
import {
	FINISH_SURFACES,
	FINISH_SURFACE_NAMES,
	FinishItem,
	FinishSurface,
	finishCategories,
	finishPreviewUrl,
	finishesOf,
	findFinish,
} from '../vroom-finish-catalog';
import { VroomFinishEditor } from '../vroom-finish-editor';

/** The finishes tab of VRoom (EditorShell.Finish.cs): surface, category, cards with a picture each, and where to lay it. */
@Component({
	selector: 'app-vroom-finish-panel',
	imports: [FormsModule, ButtonModule, CheckboxModule, SelectButtonModule, TranslateDirective],
	templateUrl: './vroom-finish-panel.component.html',
	styleUrl: './vroom-finish-panel.component.scss',
})
export class VroomFinishPanelComponent {
	readonly editor = input.required<VroomFinishEditor>();

	readonly surfaces: { label: string; value: FinishSurface }[] = FINISH_SURFACES.map((value) => ({
		label: FINISH_SURFACE_NAMES[value],
		value,
	}));
	readonly scopes = [
		{ label: 'Тільки ця стіна', value: 'wall' },
		{ label: 'Усі стіни кімнати', value: 'room' },
	];
	readonly turns = [
		{ label: 'Вздовж від дверей', value: 1 },
		{ label: 'Впоперек', value: 2 },
	];

	readonly categories = computed(() => finishCategories(this.editor().surface()));
	readonly items = computed<FinishItem[]>(() => finishesOf(this.editor().surface(), this.editor().category()));
	readonly picked = computed(() => findFinish(this.editor().pick()));
	readonly current = computed(() => findFinish(this.editor().currentId()));
	readonly bareNow = computed(() => this.editor().currentId() === 'none');

	preview(item: FinishItem): string {
		return finishPreviewUrl(item);
	}

	/** what the main button says */
	readonly applyLabel = computed(() => {
		const ed = this.editor();
		const surface = ed.surface();
		if (!ed.hasTarget) return surface === 'wall' ? 'Клацніть по стіні в квартирі' : 'Клацніть по підлозі кімнати в квартирі';
		return ed.wallOnly ? 'Застосувати: вибрана стіна' : `Застосувати для кімнати: ${ed.roomLabel()}`;
	});

	readonly clearLabel = computed(() =>
		this.editor().wallOnly ? 'Зняти покриття з вибраної стіни' : 'Зняти покриття з вибраної кімнати',
	);

	readonly hint = computed(() => {
		const surface = this.editor().surface();
		return surface === 'wall'
			? 'Клацніть по стіні в квартирі: вона підсвітиться. Потім оберіть покриття.'
			: surface === 'ceiling'
				? 'Клацніть по кімнаті: вона підсвітиться. Стеля видна в 3D, коли ввімкнено «Показати стелю».'
				: 'Клацніть по підлозі кімнати: вона підсвітиться. Потім оберіть покриття, і воно ляже одразу.';
	});

	setShowCeiling(show: boolean): void {
		this.editor().showCeiling.set(!!show);
	}
}
