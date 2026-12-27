import { Component, inject } from '@angular/core';
import { ButtonModule } from '@wawjs/ngx-prime/button';
import { TranslateDirective } from '@wawjs/ngx-translate';
import { PropertyStore } from '../property.store';

/**
 * Stands where a page has no properties to show: while they load or when loading failed (with a retry button).
 * Once they are loaded, the projected content says what "nothing here" means on that page.
 */
@Component({
	selector: 'app-property-status',
	imports: [ButtonModule, TranslateDirective],
	template: `
		@if (store.loaded()) {
			<ng-content />
		} @else if (store.error()) {
			<div role="alert">
				<p translate>Не вдалося завантажити об’єкти.</p>
				<button type="button" pButton outlined size="small" (click)="store.load()">
					<span translate>Спробувати ще раз</span>
				</button>
			</div>
		} @else {
			<p role="status" translate>Завантаження об’єктів...</p>
		}
	`,
})
export class PropertyStatusComponent {
	readonly store = inject(PropertyStore);
}
