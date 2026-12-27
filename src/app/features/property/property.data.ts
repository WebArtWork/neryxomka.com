import { computed, signal } from '@angular/core';
import { Property } from './property.interface';

/**
 * Properties, loaded from the Neryxomka Firebase (collection `properties`) by PropertyStore when the app
 * starts. Signals, so templates and computed values that read them update once the data arrives.
 * (src/data/property/property.json only seeds the collection: tools/seed-properties.mjs.)
 */
const _list = signal<Property[]>([]);
const _byId = computed(() => new Map(_list().map((property) => [property._id, property])));

export const propertyList = _list.asReadonly();

export function propertyById(id: string | null | undefined): Property | undefined {
	return id ? _byId().get(id) : undefined;
}

export function setProperties(list: Property[]): void {
	_list.set(list);
}
