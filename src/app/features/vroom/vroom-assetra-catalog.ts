import { Injectable, computed, inject, signal } from '@angular/core';
import { collection, getDocs, query, where } from 'firebase/firestore';
import { VroomFirebaseService } from './vroom-firebase.service';

/** The slug of the Assetra collection whose models are shown in VRoom. */
export const ASSETRA_COLLECTION = 'vroom';

/** One model of the catalog. */
export interface AssetraItem {
	id: string;
	title: string;
	/** the category and the tags, for the search */
	category: string;
	kind: string;
	imageUrl: string;
	modelUrl: string;
	lowModelUrl: string;
}

/** The kinds in the order of the list; a kind is shown only when the catalog has something of it. */
export const CATALOG_KINDS = [
	'Ліжка',
	'Дивани',
	'Крісла',
	'Стільці',
	'Столи',
	'Шафи та тумби',
	'Кухня й техніка',
	'Ванна й санвузол',
	'Освітлення',
	'Декор',
	'Інше',
];

/**
 * Assetra gives one wide category to all models, so the kind is read from the name of the model. The first line that
 * fits wins, so the more special words come first ("кухонна тумба" is a kitchen piece, not a cabinet).
 */
const KIND_WORDS: string[][] = [
	['Ліжка', 'ліжк'], // not "кроват": it is also in "прикроватна тумбочка"
	['Дивани', 'диван', 'канап', 'софа'],
	['Крісла', 'крісл'],
	['Стільці', 'стілец', 'стільц', 'табурет'],
	['Ванна й санвузол', 'унітаз', 'умивальник', 'ванн', 'душ', 'раковин'],
	['Кухня й техніка', 'кухонн', 'холодильн', 'плит', 'мийк', 'духов', 'пральн', 'телевіз'],
	['Столи', 'стіл', 'столик'],
	['Шафи та тумби', 'шаф', 'тумб', 'комод', 'стелаж', 'полиц'],
	['Освітлення', 'ламп', 'світильн', 'торшер', 'люстр'],
	['Декор', 'рослин', 'квіт', 'ваз', 'килим', 'картин', 'дзеркал', 'годинник'],
];

export function kindOf(title: string): string {
	const t = (title ?? '').toLowerCase();
	for (const line of KIND_WORDS) {
		for (let i = 1; i < line.length; i++) if (t.includes(line[i])) return line[0];
	}
	return 'Інше';
}

const isPhone = (): boolean => typeof navigator !== 'undefined' && /Android|iPhone|iPad|iPod|Mobi/i.test(navigator.userAgent);

/**
 * The models of Assetra that are meant for VRoom: documents of the Firestore collection `assets` of the VRoom
 * Firebase project whose `collection` is "vroom" (a title, category, tags, pictures, the GLB file, an optional light
 * GLB and a slug). They are readable by anyone, so the catalog needs no sign-in.
 */
@Injectable({ providedIn: 'root' })
export class VroomAssetraCatalog {
	private readonly _firebase = inject(VroomFirebaseService);

	readonly items = signal<AssetraItem[]>([]);
	readonly loading = signal(false);
	readonly error = signal('');
	readonly loaded = signal(false);

	/** either version of a model -> the one this device plays */
	private readonly _deviceUrl = new Map<string, string>();

	readonly kindCounts = computed(() => {
		const counts = new Map<string, number>();
		for (const item of this.items()) counts.set(item.kind, (counts.get(item.kind) ?? 0) + 1);
		return counts;
	});

	/** The version of a model this device plays: the light file on a phone when there is one, else the full model. */
	playUrl(item: AssetraItem): string {
		return isPhone() && item.lowModelUrl ? item.lowModelUrl : item.modelUrl;
	}

	/** A piece saved with the light file plays the full one on a computer and the other way round. */
	forDevice(url: string): string {
		return this._deviceUrl.get(url) ?? url;
	}

	async load(force = false): Promise<void> {
		if (this.loading() || (this.loaded() && !force)) return;
		this.loading.set(true);
		this.error.set('');
		try {
			// guests stay signed out; the documents are readable by anyone
			await this._firebase.connect().catch(() => null);
			const snapshot = await getDocs(
				query(collection(this._firebase.db, 'assets'), where('collection', '==', ASSETRA_COLLECTION)),
			);

			const items: AssetraItem[] = [];
			for (const doc of snapshot.docs) {
				const data = doc.data() as Record<string, unknown>;
				const model = str(data['model']);
				if (!model) continue;
				const title = str(data['title']) || 'Модель';
				const category = str(data['category']);
				const tags = strings(data['tags']).join(', ');
				items.push({
					id: doc.id,
					title,
					category: tags ? (category ? `${category}, ${tags}` : tags) : category,
					kind: kindOf(title),
					imageUrl: strings(data['images'])[0] ?? '',
					modelUrl: model,
					lowModelUrl: str(data['modelLow']),
				});
			}

			items.sort((a, b) => a.title.localeCompare(b.title, 'uk', { sensitivity: 'base' }));
			this._deviceUrl.clear();
			for (const item of items) {
				const play = this.playUrl(item);
				this._deviceUrl.set(item.modelUrl, play);
				if (item.lowModelUrl) this._deviceUrl.set(item.lowModelUrl, play);
			}
			this.items.set(items);
			this.loaded.set(true);
		} catch (error) {
			this.error.set(String((error as Error)?.message ?? error));
		} finally {
			this.loading.set(false);
		}
	}
}

const str = (value: unknown): string => (typeof value === 'string' ? value : '');
const strings = (value: unknown): string[] =>
	Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string' && v !== '') : [];
