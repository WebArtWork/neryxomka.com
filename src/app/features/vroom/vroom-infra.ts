/**
 * The utility networks of an apartment: the kinds of pieces with their heights, the colours of the five
 * networks, and the rules a piece is checked against (a simplified Ukrainian practice, DBN / PUE). Ported
 * from ApartmentWallBuilder.AutoInfra.cs (InfraKinds), ApartmentWallBuilder.InfraEdit.cs (CheckInfra) and
 * EditorShell.Warning.cs. A piece that breaks a rule is still allowed: the rules only produce warnings.
 */
import { Vec2, distance } from './vroom-geometry';
import { VroomInfraItem, VroomNetwork } from './vroom.interface';
import { InfraPlan, dDoor, dWin, itemPoint, leafZone, roomLabel, roomOfItem } from './vroom-infra-plan';

export const INFRA_NET_NAMES = ['Електрика', 'Сантехніка', 'ОВК: опалення, вентиляція', 'Газ', 'Слабкострумові мережі'];

/** Short names, for badges and buttons. */
export const INFRA_NET_SHORT = ['Електрика', 'Сантехніка', 'ОВК', 'Газ', 'Слабкострумові'];

export const INFRA_WARN_TITLES = [
	'Порушення правил електромереж',
	'Порушення правил сантехніки',
	'Порушення правил ОВК',
	'Порушення правил для газових мереж',
	'Порушення правил слабкострумових мереж',
];

/** One colour per network: electrical, water, heating and ventilation, gas, low voltage (hex). */
export const INFRA_NET_COLORS = [0xffc531, 0x3aa0ff, 0x6ee8a8, 0xff8a3d, 0xb58cff];

/** CSS colours of the networks, for the panel and the plan overlay. */
export const INFRA_NET_CSS = ['#ffc531', '#3aa0ff', '#34d399', '#ff8a3d', '#b58cff'];

export const INFRA_HOT_COLOR = 0xff5c5c;

export interface InfraKind {
	kind: string;
	label: string;
	net: VroomNetwork;
	/** the usual height above the floor, metres */
	h: number;
	/** a free piece (a lamp): it does not stick to a wall */
	free?: boolean;
}

export const INFRA_KINDS: InfraKind[] = [
	{ kind: 'panel', label: 'Електрощит', net: 0, h: 1.6 },
	{ kind: 'lamp', label: 'Світильник', net: 0, h: 2.62, free: true },
	{ kind: 'switch', label: 'Вимикач', net: 0, h: 0.9 },
	{ kind: 'socket', label: 'Розетка', net: 0, h: 0.3 },
	{ kind: 'wriser', label: 'Стояк води', net: 1, h: 1.3 },
	{ kind: 'toilet', label: 'Унітаз', net: 1, h: 0.2 },
	{ kind: 'basin', label: 'Умивальник', net: 1, h: 0.85 },
	{ kind: 'bath', label: 'Ванна / душ', net: 1, h: 0.25 },
	{ kind: 'washer', label: 'Пральна машина', net: 1, h: 0.43 },
	{ kind: 'sink', label: 'Мийка', net: 1, h: 0.88 },
	{ kind: 'dishwasher', label: 'Посудомийка', net: 1, h: 0.4 },
	{ kind: 'hriser', label: 'Стояк опалення', net: 2, h: 1.3 },
	{ kind: 'radiator', label: 'Радіатор', net: 2, h: 0.4 },
	{ kind: 'towel', label: 'Рушникосушка', net: 2, h: 1.0 },
	{ kind: 'vent', label: 'Витяжка', net: 2, h: 2.35 },
	{ kind: 'valve', label: 'Припливний клапан', net: 2, h: 2.4 },
	{ kind: 'cooker', label: 'Газова плита', net: 3, h: 0.55 },
	{ kind: 'gasriser', label: 'Газовий стояк', net: 3, h: 1.7 },
	{ kind: 'board', label: 'Слабкострумовий щиток', net: 4, h: 1.6 },
	{ kind: 'lvpoint', label: 'Точка ТБ / інтернету', net: 4, h: 0.4 },
];

export function infraDef(kind: string): InfraKind {
	return INFRA_KINDS.find((k) => k.kind === kind) ?? INFRA_KINDS[3];
}

export function infraKindsOf(net: number): InfraKind[] {
	return INFRA_KINDS.filter((k) => k.net === net);
}

export const GANG_NAMES = ['одинарна', 'подвійна', 'потрійна', 'четверна', "п'ятірна"];

export const ITEM_MIN_HEIGHT = 0;
export const ITEM_MAX_HEIGHT = 3;

export function cloneInfraItem(a: VroomInfraItem): VroomInfraItem {
	return { ...a };
}

/** 0,30 м */
export function fmtMetres(v: number): string {
	return `${v.toFixed(2).replace('.', ',')} м`;
}

export function newInfraItem(id: number, kind: string, p: Vec2, n: Vec2, h = -1, w = 0): VroomInfraItem {
	const def = infraDef(kind);
	return { id, net: def.net, kind, x: p.x, z: p.z, h: h >= 0 ? h : def.h, nx: n.x, nz: n.z, w, gang: 0 };
}

/** The next free id for a list of pieces. */
export function nextInfraId(items: VroomInfraItem[]): number {
	return items.reduce((m, it) => Math.max(m, it.id + 1), 1);
}

// ------------------------------------------------------------------ the rules: warnings, never bans

export interface InfraWarning {
	/** the piece the warning is about, -1 for the whole plan */
	item: number;
	net: number;
	text: string;
	/** a second line: what to do about it */
	hint: string;
}

export const DEFAULT_WARNING_HINT = 'Елемент можна залишити як є, але його розташування не відповідає рекомендованим нормам.';

/** Checks every piece against the rules of placing. Returns one warning per broken rule. */
export function checkInfra(plan: InfraPlan, items: VroomInfraItem[]): InfraWarning[] {
	const out: InfraWarning[] = [];
	const warn = (it: VroomInfraItem | null, text: string, hint = DEFAULT_WARNING_HINT, net = -1) =>
		out.push({ item: it ? it.id : -1, net: it ? it.net : net, text, hint });

	const water = items.filter((it) => ['bath', 'basin', 'sink', 'toilet'].includes(it.kind));
	const gas = items.filter((it) => it.kind === 'cooker' || it.kind === 'gasriser');
	const socketsOf = new Map<number, number>();

	for (const it of items) {
		const p = itemPoint(it);
		const r = roomOfItem(plan, it);
		const label = infraDef(it.kind).label;

		if (r < 0) {
			warn(it, `${label} розташовано поза приміщеннями квартири. Обладнання слід встановлювати всередині приміщень.`);
			continue;
		}

		const room = `«${roomLabel(plan, r)}»`;
		const rk = plan.rooms[r].kind;

		switch (it.kind) {
			case 'socket':
				socketsOf.set(r, (socketsOf.get(r) ?? 0) + 1);
				if (it.h < 0.3 - 1e-3)
					warn(it, `Розетку в приміщенні ${room} встановлено надто низько: ${fmtMetres(it.h)} від підлоги. Згідно з ПУЕ розетки розміщують на висоті не менше ніж 0,3 м.`);
				if (it.h > 1.6)
					warn(it, `Розетку в приміщенні ${room} встановлено надто високо: ${fmtMetres(it.h)}. Звичайна висота розеток: до 1,6 м від підлоги.`);
				if (rk === 'kitchen' && (it.h < 0.9 || it.h > 1.3) && it.h >= 0.3)
					warn(it, `Розетку на кухні (${fmtMetres(it.h)}) рекомендовано встановлювати над стільницею, на висоті 1,0 до 1,2 м.`);
				if (rk === 'bath') {
					if (it.h < 1.0)
						warn(it, `У санвузлі розетку (${fmtMetres(it.h)}) слід встановлювати не нижче ніж 1,0 м від підлоги, у вологозахищеному виконанні (IP44) та через пристрій захисного відключення.`);
					for (const w of water) {
						if (distance(p, itemPoint(w)) < 0.6) {
							warn(it, `Розетку в санвузлі розташовано ближче ніж 0,6 м до водопровідної точки («${infraDef(w.kind).label}»).`);
							break;
						}
					}
				}
				if (dDoor(plan, p) < 0.3 || leafZone(plan, p))
					warn(it, `Розетку в приміщенні ${room} розташовано в дверному отворі, ближче ніж 0,3 м до нього або там, де відкривається полотно дверей.`);
				for (const g of gas) {
					if (distance(p, itemPoint(g)) < 0.5) {
						warn(it, `Розетку в приміщенні ${room} розташовано ближче ніж 0,5 м до газового обладнання. Мінімальна відстань за ДБН: 0,5 м.`);
						break;
					}
				}
				break;
			case 'switch':
				if (it.h < 0.8 || it.h > 1.1)
					warn(it, `Вимикач у приміщенні ${room} встановлено на висоті ${fmtMetres(it.h)}. Звичайна висота вимикачів: 0,8 до 1,1 м від підлоги.`);
				if (rk === 'bath') warn(it, 'Вимикач розміщено всередині санвузла. Вимикачі для вологих приміщень слід виносити за його межі.');
				if (dDoor(plan, p) > 1.2)
					warn(it, `Вимикач у приміщенні ${room} розташовано далеко від дверей (${fmtMetres(dDoor(plan, p))}). Його слід встановлювати біля дверного отвору.`);
				break;
			case 'lamp':
				if (dDoor(plan, p) < 0.4)
					warn(it, `Світильник у приміщенні ${room} розташовано ближче ніж 0,4 м до дверного отвору. Світильники слід розміщувати в межах приміщення, не над дверима.`);
				break;
			case 'panel':
				if (it.h < 1.4 || it.h > 1.8)
					warn(it, `Електрощит встановлено на висоті ${fmtMetres(it.h)}. Рекомендована висота: 1,4 до 1,8 м від підлоги.`);
				if (rk === 'bath' || rk === 'kitchen') warn(it, `Електрощит розміщено в приміщенні ${room}. Щит не слід встановлювати у санвузлі або на кухні.`);
				break;
			case 'wriser': case 'toilet': case 'basin': case 'bath': case 'washer': case 'sink': case 'dishwasher':
				if (rk !== 'bath' && rk !== 'kitchen' && !(it.kind === 'washer' && rk === 'hall'))
					warn(it, `${label} розташовано в приміщенні ${room}. Водопровідні точки слід розміщувати в санвузлі або на кухні.`);
				break;
			case 'radiator':
				if (rk === 'balcony') warn(it, `Радіатор розміщено на балконі ${room}. Балкони й лоджії не опалюють.`);
				if (dWin(plan, p) > 0.6)
					warn(it, `Радіатор у приміщенні ${room} розташовано на відстані ${fmtMetres(dWin(plan, p))} від вікна. Радіатори встановлюють під вікнами.`);
				if (it.h < 0.1) warn(it, `Радіатор встановлено надто низько (${fmtMetres(it.h)}): відстань до підлоги має бути не менше 0,1 м.`);
				break;
			case 'vent':
				if (rk !== 'bath' && rk !== 'kitchen') warn(it, `Витяжну решітку розташовано в приміщенні ${room}. Витяжку влаштовують на кухні та в санвузлах.`);
				if (it.h < 2.0) warn(it, `Витяжну решітку встановлено на висоті ${fmtMetres(it.h)}. Її розташовують під стелею, не нижче ніж 2,0 м.`);
				break;
			case 'cooker':
				if (rk !== 'kitchen') warn(it, `Газову плиту розміщено в приміщенні ${room}. Згідно з ДБН В.2.5-20 газові прилади встановлюють лише на кухні.`);
				if (dWin(plan, p) < 0.5) warn(it, 'Газову плиту розташовано ближче ніж 0,5 м до вікна.');
				if (dDoor(plan, p) < 0.8) warn(it, 'Газову плиту розташовано ближче ніж 0,8 м до дверей.');
				break;
			case 'gasriser':
				if (rk !== 'kitchen') warn(it, `Газовий стояк розміщено в приміщенні ${room}. Газові мережі прокладають лише до кухні.`);
				break;
			case 'board':
				if (rk === 'bath') warn(it, 'Слабкострумовий щиток розміщено у санвузлі.');
				break;
			case 'lvpoint':
				if (it.h < 0.3 - 1e-3) warn(it, `Точку підключення (ТБ, інтернет) в приміщенні ${room} встановлено надто низько: ${fmtMetres(it.h)}.`);
				break;
		}
	}

	// per room: enough sockets
	plan.rooms.forEach((room, r) => {
		if (room.kind === 'bath' || room.kind === 'balcony') return;
		const have = socketsOf.get(r) ?? 0;
		const need = room.kind === 'kitchen' ? 4 : room.kind === 'hall' ? 1 : Math.max(2, Math.ceil(room.area / 6));
		if (have < need)
			warn(null, `У приміщенні «${roomLabel(plan, r)}» ${have} розеток із ${need} рекомендованих (орієнтовно одна на 6 м², на кухні не менше 4).`, 'Додайте розетки в цьому приміщенні.', 0);
	});

	if (!items.some((i) => i.kind === 'panel')) warn(null, 'Електрощит відсутній: електромережа не має джерела живлення.', 'Додайте електрощит у коридорі біля вхідних дверей.', 0);
	if (plan.rooms.some((r) => r.kind === 'kitchen') && !items.some((i) => i.kind === 'cooker'))
		warn(null, 'На кухні немає газового обладнання (Газова плита).', 'Додайте газову плиту на кухні.', 3);

	return out;
}
