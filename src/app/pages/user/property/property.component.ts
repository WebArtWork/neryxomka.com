import { Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { map } from 'rxjs';
import { ButtonModule } from '@wawjs/ngx-prime/button';
import { CardModule } from '@wawjs/ngx-prime/card';
import { TranslateDirective } from '@wawjs/ngx-translate';
import { PropertyViewComponent } from '../../../features/property/property-view/property-view.component';
import { PropertyStatusComponent } from '../../../features/property/property-status/property-status.component';
import { Property } from '../../../features/property/property.interface';
import { propertyById } from '../../../features/property/property.data';
import { PropertyRelations, relationsForProperty } from '../../../features/property/property-relations';

@Component({
	imports: [PropertyViewComponent, PropertyStatusComponent, ButtonModule, CardModule, RouterLink, TranslateDirective],
	templateUrl: './property.component.html',
	styleUrl: './property.component.scss',
})
export class PropertyComponent {
	private readonly _route = inject(ActivatedRoute);

	private readonly _id = toSignal(
		this._route.paramMap.pipe(map((params) => params.get('id'))),
		{ initialValue: null },
	);

	readonly entity = computed<Property | undefined>(() =>
		propertyById(this._id()),
	);

	readonly relations = computed<PropertyRelations | null>(() => {
		const property = this.entity();
		return property ? relationsForProperty(property) : null;
	});

}
