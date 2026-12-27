import { Component, computed, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from '@wawjs/ngx-prime/button';
import { InputTextModule } from '@wawjs/ngx-prime/inputtext';
import { SelectModule } from '@wawjs/ngx-prime/select';
import { TranslateDirective } from '@wawjs/ngx-translate';
import { AssetraItem, CATALOG_KINDS, VroomAssetraCatalog } from '../vroom-assetra-catalog';
import { VroomFurnitureEditor } from '../vroom-furniture-editor';
import { HUNG_FROM } from '../vroom-furniture';

/** The side panel of the furniture editor: the Assetra catalog (search, kinds) and the properties of the selected piece. */
@Component({
	selector: 'app-vroom-furniture-panel',
	imports: [FormsModule, ButtonModule, InputTextModule, SelectModule, TranslateDirective],
	templateUrl: './vroom-furniture-panel.component.html',
	styleUrl: './vroom-furniture-panel.component.scss',
})
export class VroomFurniturePanelComponent {
	readonly editor = input.required<VroomFurnitureEditor>();

	readonly catalog = inject(VroomAssetraCatalog);

	readonly search = signal('');
	readonly kind = signal('');

	readonly project = computed(() => this.editor().project());
	readonly piece = computed(() => {
		this.editor().historyVersion();
		const project = this.project();
		const index = this.editor().selection();
		return project && index !== null ? (project.furniture[index] ?? null) : null;
	});
	readonly hung = computed(() => (this.piece()?.y ?? 0) > HUNG_FROM);
	readonly count = computed(() => this.project()?.furniture.length ?? 0);
	readonly carrying = computed(() => this.editor().carry());

	/** the kinds of the list with how many models each has; a kind is shown only when the catalog has something of it */
	readonly kindOptions = computed(() => {
		const counts = this.catalog.kindCounts();
		const options = [{ label: `Усі (${this.catalog.items().length})`, value: '' }];
		for (const kind of CATALOG_KINDS) {
			const n = counts.get(kind);
			if (n) options.push({ label: `${kind} (${n})`, value: kind });
		}
		return options;
	});

	readonly shown = computed(() => {
		const search = this.search().trim().toLowerCase();
		const kind = this.kind();
		return this.catalog
			.items()
			.filter(
				(item) =>
					(!kind || item.kind === kind) &&
					(!search || item.title.toLowerCase().includes(search) || item.category.toLowerCase().includes(search)),
			);
	});

	constructor() {
		void this.catalog.load();
	}

	place(item: AssetraItem): void {
		void this.editor().startPlacing(item.title, this.catalog.playUrl(item));
	}

	reload(): void {
		void this.catalog.load(true);
	}

	angleChanged(event: Event): void {
		this.editor().setAngle(Number((event.target as HTMLInputElement).value));
	}

	heightChanged(event: Event): void {
		this.editor().setHeight(Number((event.target as HTMLInputElement).value));
	}

	round(value: number, digits = 2): number {
		const k = 10 ** digits;
		return Math.round(value * k) / k;
	}
}
