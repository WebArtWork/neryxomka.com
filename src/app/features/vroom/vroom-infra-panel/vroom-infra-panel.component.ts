import { Component, computed, effect, input, untracked } from '@angular/core';
import { ButtonModule } from '@wawjs/ngx-prime/button';
import { InputTextModule } from '@wawjs/ngx-prime/inputtext';
import { SelectButtonModule } from '@wawjs/ngx-prime/selectbutton';
import { TranslateDirective } from '@wawjs/ngx-translate';
import { FormsModule } from '@angular/forms';
import { VroomInfraEditor } from '../vroom-infra-editor';
import {
	GANG_NAMES,
	INFRA_NET_CSS,
	INFRA_NET_NAMES,
	INFRA_WARN_TITLES,
	fmtMetres,
	infraDef,
	infraKindsOf,
} from '../vroom-infra';
import { roomLabel, roomOfItem } from '../vroom-infra-plan';

/**
 * The side panel of the networks tab (EditorShell.cs BuildEditTech): lay out everything automatically, switch
 * between the five sections, add, choose, move up and down and delete pieces, and read the rule warnings.
 */
@Component({
	selector: 'app-vroom-infra-panel',
	imports: [FormsModule, ButtonModule, InputTextModule, SelectButtonModule, TranslateDirective],
	templateUrl: './vroom-infra-panel.component.html',
	styleUrl: './vroom-infra-panel.component.scss',
})
export class VroomInfraPanelComponent {
	readonly editor = input.required<VroomInfraEditor>();

	readonly names = INFRA_NET_NAMES;
	readonly colors = INFRA_NET_CSS;
	readonly warnTitles = INFRA_WARN_TITLES;
	readonly gangs = GANG_NAMES.map((label, index) => ({ label: String(index + 1), title: label, value: index + 1 }));
	readonly metres = fmtMetres;
	readonly label = (kind: string): string => infraDef(kind).label;

	readonly project = computed(() => this.editor().project());
	readonly mode = computed(() => this.project()?.infraMode ?? 2);
	readonly net = computed(() => this.editor().net());
	readonly kinds = computed(() => infraKindsOf(this.net()));
	readonly counts = computed(() => {
		const counts = [0, 0, 0, 0, 0];
		for (const item of this.editor().items()) counts[item.net]++;
		return counts;
	});

	/** the pieces of the chosen section, with the room each stands in */
	readonly list = computed(() => {
		const plan = this.editor().plan();
		const net = this.net();
		return this.editor()
			.items()
			.filter((item) => item.net === net)
			.map((item) => {
				const room = plan ? roomOfItem(plan, item) : -1;
				return { item, label: infraDef(item.kind).label, room: plan && room >= 0 ? roomLabel(plan, room) : 'поза приміщеннями' };
			});
	});

	readonly warnings = computed(() => this.editor().warnings().filter((w) => w.net === this.net() || w.net < 0));

	constructor() {
		// the networks follow the plan: laid out again when the plan changed (never over hand-made edits)
		effect(() => {
			this.project();
			untracked(() => this.editor().sync());
		});
	}

	itemLabel(id: number): string {
		const item = this.editor().items().find((i) => i.id === id);
		return item ? infraDef(item.kind).label : '';
	}

	typedHeight(event: Event): void {
		const value = (event.target as HTMLInputElement).valueAsNumber;
		if (Number.isFinite(value)) this.editor().setHeight(value);
	}

	typedWidth(event: Event): void {
		const value = (event.target as HTMLInputElement).valueAsNumber;
		if (Number.isFinite(value)) this.editor().setWidth(value);
	}
}
