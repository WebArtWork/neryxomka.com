/**
 * The catalog of finishes, ported from VRoom (FinishCatalog.cs): coverings for the floor, the walls and the
 * ceiling. Pictures are drawn by the program (no image files) in a way that repeats without a seam.
 * The pixel math is pure (finishPixels); the Canvas 2D side (finishCanvas) is only used in the browser.
 */

export type FinishSurface = 'floor' | 'wall' | 'ceiling';

export const FINISH_SURFACES: readonly FinishSurface[] = ['floor', 'wall', 'ceiling'];
export const FINISH_SURFACE_NAMES: Record<FinishSurface, string> = {
	floor: 'Підлога',
	wall: 'Стіни',
	ceiling: 'Стеля',
};

type Rgb = [number, number, number];

export interface FinishItem {
	id: string;
	surface: FinishSurface;
	category: string;
	title: string;
	pattern: string;
	/** colours as #rrggbb */
	a: string;
	b: string;
	c: string;
	/** how many planks / tiles / stripes across one picture */
	n: number;
	/** metres covered by one picture */
	scale: number;
	/** 0 matt ... 1 glossy */
	gloss: number;
	/** a flat colour (paint): no picture is needed */
	plain: boolean;
}

const ITEMS: FinishItem[] = [];
const BY_ID = new Map<string, FinishItem>();

function add(
	surface: FinishSurface,
	category: string,
	id: string,
	title: string,
	pattern: string,
	a: string,
	b = 'FFFFFF',
	c = 'FFFFFF',
	n = 4,
	scale = 1,
	gloss = 0.25,
): void {
	const item: FinishItem = {
		id,
		surface,
		category,
		title,
		pattern,
		a: '#' + a,
		b: '#' + b,
		c: '#' + c,
		n,
		scale,
		gloss,
		plain: pattern === 'plain',
	};
	ITEMS.push(item);
	BY_ID.set(id, item);
}

// ---- floor: laminate
add('floor', 'Ламінат', 'f-lam-oak', 'Дуб світлий', 'planks', 'DDBE90', 'C9A36F', '7A5C38', 6, 1.2, 0.3);
add('floor', 'Ламінат', 'f-lam-oak-nat', 'Дуб натуральний', 'planks', 'C79B63', 'B0864F', '6A4A2A', 6, 1.2, 0.3);
add('floor', 'Ламінат', 'f-lam-oak-dark', 'Дуб темний', 'planks', '8C5E37', '744826', '3E2814', 6, 1.2, 0.3);
add('floor', 'Ламінат', 'f-lam-walnut', 'Горіх', 'planks', '6E4529', '5B381F', '2E1B0D', 6, 1.2, 0.3);
add('floor', 'Ламінат', 'f-lam-grey', 'Сірий ясен', 'planks', 'A8A19A', '8F887F', '55504A', 6, 1.2, 0.3);
add('floor', 'Ламінат', 'f-lam-white', 'Вибілений дуб', 'planks', 'E8E1D5', 'D9CFBF', '9A8F7E', 6, 1.2, 0.3);
add('floor', 'Ламінат', 'f-lam-diag', 'Дуб, по діагоналі', 'diagplanks', 'D2AE7B', 'BC955E', '6F5232', 6, 1.2, 0.3);

// ---- floor: linoleum
add('floor', 'Лінолеум', 'f-lin-beige', 'Бежевий', 'speckle', 'D9C9A5', 'C2AE85', 'FFFFFF', 4, 1, 0.15);
add('floor', 'Лінолеум', 'f-lin-grey', 'Сірий', 'speckle', 'B9B9B6', '9C9C99', 'FFFFFF', 4, 1, 0.15);
add('floor', 'Лінолеум', 'f-lin-blue', 'Сіро-блакитний', 'speckle', '9FB0BF', '84969F', 'FFFFFF', 4, 1, 0.15);
add('floor', 'Лінолеум', 'f-lin-brown', 'Коричневий', 'speckle', '8B6B4F', '6F523A', 'FFFFFF', 4, 1, 0.15);
add('floor', 'Лінолеум', 'f-lin-terra', 'Теракотовий', 'speckle', 'B9715A', '9C5A45', 'FFFFFF', 4, 1, 0.15);
add('floor', 'Лінолеум', 'f-lin-green', 'Оливковий', 'speckle', '9DA67C', '838C62', 'FFFFFF', 4, 1, 0.15);
add('floor', 'Лінолеум', 'f-lin-wood', 'Під дошку', 'planks', 'C8A77B', 'B4915F', '6E5535', 3, 1.5, 0.15);

// ---- floor: tiles
add('floor', 'Плитка', 'f-tile-white', 'Біла', 'tiles', 'EEEDE9', 'EEEDE9', 'BDBBB5', 4, 1.2, 0.7);
add('floor', 'Плитка', 'f-tile-grey', 'Сіра', 'tiles', 'A7A8AA', 'A7A8AA', '7C7D80', 4, 1.2, 0.6);
add('floor', 'Плитка', 'f-tile-beige', 'Бежева', 'tiles', 'D8C7A8', 'D8C7A8', 'A8977A', 4, 1.2, 0.6);
add('floor', 'Плитка', 'f-tile-graphite', 'Графіт', 'tiles', '4A4C52', '4A4C52', '2B2C30', 4, 1.2, 0.6);
add('floor', 'Плитка', 'f-tile-terra', 'Теракот', 'tiles', 'B5654A', 'B5654A', '7E4332', 4, 1.2, 0.5);
add('floor', 'Плитка', 'f-tile-check', 'Шахова, чорно-біла', 'checker', 'F1F0EC', '2A2B2F', '8D8D8D', 8, 2.4, 0.7);
add('floor', 'Плитка', 'f-tile-checkgrey', 'Шахова, сіра', 'checker', 'D7D7D5', '8E9094', '70727A', 8, 2.4, 0.7);
add('floor', 'Плитка', 'f-tile-mosaic', 'Мозаїка синя', 'tiles', '3F7EA6', '3F7EA6', 'C9D8E2', 16, 1.2, 0.8);
add('floor', 'Плитка', 'f-tile-marble', 'Мармур білий', 'marble', 'F0EEEA', 'A9A8A8', 'FFFFFF', 4, 2, 0.8);

// ---- floor: parquet
add('floor', 'Паркет', 'f-par-weave', 'Плетінка, дуб', 'basket', 'CDA775', 'B68E5C', '6B4F2E', 4, 1.2, 0.4);
add('floor', 'Паркет', 'f-par-weave-dark', 'Плетінка, горіх', 'basket', '7C5233', '5F3C23', '32200F', 4, 1.2, 0.4);
add('floor', 'Паркет', 'f-par-weave-ash', 'Плетінка, ясен', 'basket', 'D9C8A8', 'C6B38F', '7C6E54', 4, 1.2, 0.4);
add('floor', 'Паркет', 'f-par-herring', 'Ялинка, дуб', 'herring', 'CBA470', 'B58C57', '5E4426', 4, 1.2, 0.4);
add('floor', 'Паркет', 'f-par-herring-dark', 'Ялинка, венге', 'herring', '5A3B26', '46291A', '21120A', 4, 1.2, 0.4);

// ---- floor: boards, concrete
add('floor', 'Дерево', 'f-wood-light', 'Дошка світла', 'planks', 'D8B98B', 'C4A06F', '6F5535', 4, 1.5, 0.2);
add('floor', 'Дерево', 'f-wood-honey', 'Дошка медова', 'planks', 'BD8A4C', 'A87638', '5F4020', 4, 1.5, 0.2);
add('floor', 'Дерево', 'f-wood-dark', 'Дошка темна', 'planks', '5F4330', '4B3322', '241811', 4, 1.5, 0.2);
add('floor', 'Дерево', 'f-wood-grey', 'Дошка сіра', 'planks', '9B948A', '857E74', '4B463F', 4, 1.5, 0.2);
add('floor', 'Камінь', 'f-conc-light', 'Бетон світлий', 'concrete', 'C3C3C1', 'AEAEAC', 'FFFFFF', 4, 2, 0.2);
add('floor', 'Камінь', 'f-conc-dark', 'Бетон темний', 'concrete', '6D6E70', '59595C', 'FFFFFF', 4, 2, 0.2);

// ---- walls: paint
const PAINTS: [string, string, string][] = [
	['w-p-white', 'Білий', 'F6F5F1'],
	['w-p-milk', 'Молочний', 'F1EBDD'],
	['w-p-cream', 'Кремовий', 'EAD9B5'],
	['w-p-beige', 'Бежевий', 'D9C3A0'],
	['w-p-sand', 'Пісочний', 'CBB28A'],
	['w-p-lgrey', 'Світло-сірий', 'D5D6D6'],
	['w-p-grey', 'Сірий', 'A5A7A9'],
	['w-p-graphite', 'Графіт', '5A5D63'],
	['w-p-sky', 'Блакитний', 'B9D2E3'],
	['w-p-blue', 'Синій', '4A6C93'],
	['w-p-navy', 'Темно-синій', '27365A'],
	['w-p-mint', "М'ятний", 'BFDDCB'],
	['w-p-olive', 'Оливковий', '9A9E73'],
	['w-p-green', 'Зелений', '5F8062'],
	['w-p-rose', 'Пудровий', 'E5C3C1'],
	['w-p-peach', 'Персиковий', 'F0C9A9'],
	['w-p-yellow', 'Жовтий', 'F0DC93'],
	['w-p-terra', 'Теракотовий', 'B9694F'],
	['w-p-lilac', 'Бузковий', 'C7B8D8'],
	['w-p-brown', 'Шоколадний', '6B4A3A'],
];
for (const [id, title, color] of PAINTS) add('wall', 'Фарба', id, title, 'plain', color, 'FFFFFF', 'FFFFFF', 1, 1, 0.1);

// ---- walls: wallpaper
add('wall', 'Шпалери', 'w-wp-stripe-beige', 'Смужка, беж', 'stripes', 'E9DFC9', 'D9C9A5', 'FFFFFF', 8, 0.8, 0.05);
add('wall', 'Шпалери', 'w-wp-stripe-blue', 'Смужка, блакить', 'stripes', 'EEF1F2', 'BCD0DF', 'FFFFFF', 8, 0.8, 0.05);
add('wall', 'Шпалери', 'w-wp-stripe-green', 'Смужка, зелень', 'stripes', 'EEF0E4', 'B7C9A5', 'FFFFFF', 8, 0.8, 0.05);
add('wall', 'Шпалери', 'w-wp-stripe-grey', 'Смужка, сірі', 'stripes', 'E7E7E5', 'B8BABD', 'FFFFFF', 8, 0.8, 0.05);
add('wall', 'Шпалери', 'w-wp-dots', 'Горошок', 'dots', 'F1E9DA', 'D7A8A0', 'FFFFFF', 6, 0.6, 0.05);
add('wall', 'Шпалери', 'w-wp-dots-blue', 'Горошок, синій', 'dots', 'ECEFF1', '6E8FB3', 'FFFFFF', 6, 0.6, 0.05);
add('wall', 'Шпалери', 'w-wp-diamond', 'Геометрія, беж', 'diamond', 'E8DDC6', 'C8B48A', 'FFFFFF', 4, 0.8, 0.05);
add('wall', 'Шпалери', 'w-wp-diamond-grey', 'Геометрія, сіра', 'diamond', 'DADBDC', '9EA1A6', 'FFFFFF', 4, 0.8, 0.05);
add('wall', 'Шпалери', 'w-wp-floral', 'Квіти, крем', 'floral', 'EFE6D2', 'C7A67A', 'FFFFFF', 1, 0.5, 0.05);
add('wall', 'Шпалери', 'w-wp-floral-blue', 'Квіти, блакить', 'floral', 'E9EEF2', '7FA0BE', 'FFFFFF', 1, 0.5, 0.05);
add('wall', 'Шпалери', 'w-wp-floral-rose', 'Квіти, рожеві', 'floral', 'F3E7E4', 'D49A9A', 'FFFFFF', 1, 0.5, 0.05);

// ---- walls: tiles, brick, panels
add('wall', 'Плитка', 'w-t-subway-white', 'Кабанчик, білий', 'subway', 'F2F1EE', 'F2F1EE', 'C9C7C1', 8, 0.8, 0.75);
add('wall', 'Плитка', 'w-t-subway-grey', 'Кабанчик, сірий', 'subway', 'A9ABAD', 'A9ABAD', '7E8083', 8, 0.8, 0.75);
add('wall', 'Плитка', 'w-t-subway-green', 'Кабанчик, зелений', 'subway', '6E9C86', '6E9C86', 'E6EBE7', 8, 0.8, 0.8);
add('wall', 'Плитка', 'w-t-subway-blue', 'Кабанчик, синій', 'subway', '3F6A94', '3F6A94', 'E6EBF0', 8, 0.8, 0.8);
add('wall', 'Плитка', 'w-t-square-white', 'Квадратна біла', 'tiles', 'F0EFEB', 'F0EFEB', 'BFBDB6', 4, 1.2, 0.7);
add('wall', 'Плитка', 'w-t-square-beige', 'Квадратна бежева', 'tiles', 'DCCDB1', 'DCCDB1', 'A99A7E', 4, 1.2, 0.7);
add('wall', 'Плитка', 'w-t-mosaic', 'Мозаїка блакитна', 'tiles', '7FB4C8', '7FB4C8', 'E2EDF1', 16, 1.2, 0.8);
add('wall', 'Плитка', 'w-t-marble', 'Мармур', 'marble', 'F0EEEA', 'A9A8A8', 'FFFFFF', 4, 2, 0.8);
add('wall', 'Цегла', 'w-b-red', 'Цегла червона', 'brick', 'A4523C', '8E4330', 'CFC6B8', 8, 1, 0.1);
add('wall', 'Цегла', 'w-b-white', 'Цегла біла', 'brick', 'ECEAE4', 'DDDAD2', 'B5B1A8', 8, 1, 0.1);
add('wall', 'Цегла', 'w-b-grey', 'Цегла сіра', 'brick', '8C8E91', '7A7C80', 'B7B7B5', 8, 1, 0.1);
add('wall', 'Дерево й бетон', 'w-w-light', 'Панелі світлі', 'planksv', 'D9BE95', 'C7A877', '7D6240', 8, 1, 0.2);
add('wall', 'Дерево й бетон', 'w-w-dark', 'Панелі темні', 'planksv', '5E4331', '4B3426', '241812', 8, 1, 0.2);
add('wall', 'Дерево й бетон', 'w-w-grey', 'Панелі сірі', 'planksv', 'A39D95', '8E887F', '55504A', 8, 1, 0.2);
add('wall', 'Дерево й бетон', 'w-conc', 'Бетон', 'concrete', 'BEBEBC', 'A8A8A6', 'FFFFFF', 4, 2, 0.1);

// ---- ceiling
add('ceiling', 'Фарба', 'c-p-white', 'Білий', 'plain', 'FAF9F6', 'FFFFFF', 'FFFFFF', 1, 1, 0.05);
add('ceiling', 'Фарба', 'c-p-cream', 'Кремовий', 'plain', 'F0E6CF', 'FFFFFF', 'FFFFFF', 1, 1, 0.05);
add('ceiling', 'Фарба', 'c-p-grey', 'Світло-сірий', 'plain', 'DCDDDD', 'FFFFFF', 'FFFFFF', 1, 1, 0.05);
add('ceiling', 'Фарба', 'c-p-sky', 'Блакитний', 'plain', 'D5E3EE', 'FFFFFF', 'FFFFFF', 1, 1, 0.05);
add('ceiling', 'Фарба', 'c-p-graphite', 'Графіт', 'plain', '5E6168', 'FFFFFF', 'FFFFFF', 1, 1, 0.05);
add('ceiling', 'Панелі', 'c-pan-white', 'Панелі білі', 'planksv', 'F2F1EE', 'E6E4DF', 'B9B6AF', 8, 1, 0.2);
add('ceiling', 'Панелі', 'c-pan-wood', 'Панелі дерево', 'planksv', 'D7B88C', 'C4A276', '7D6240', 8, 1, 0.2);
add('ceiling', 'Панелі', 'c-pan-dark', 'Панелі темні', 'planksv', '5E4331', '4B3426', '241812', 8, 1, 0.2);
add('ceiling', 'Плитка', 'c-tile-white', 'Плитка «Армстронг»', 'tiles', 'F3F3F1', 'F3F3F1', 'C5C5C1', 2, 1.2, 0.1);

/** The covering used for a ceiling nobody chose a covering for, when the ceiling is shown. */
export const DEFAULT_CEILING_ID = 'c-p-white';

export const FINISH_ITEMS: readonly FinishItem[] = ITEMS;

export function findFinish(id: string | null | undefined): FinishItem | null {
	return id ? (BY_ID.get(id) ?? null) : null;
}

export function finishCategories(surface: FinishSurface): string[] {
	const list: string[] = [];
	for (const item of ITEMS) if (item.surface === surface && !list.includes(item.category)) list.push(item.category);
	return list;
}

export function finishesOf(surface: FinishSurface, category = ''): FinishItem[] {
	return ITEMS.filter((item) => item.surface === surface && (!category || item.category === category));
}

// ------------------------------------------------------------------ the pictures

const rgbCache = new Map<string, Rgb>();

/** #rrggbb as 0..1 channels (cached). */
export function finishRgb(hex: string): Rgb {
	let rgb = rgbCache.get(hex);
	if (!rgb) {
		const v = parseInt(hex.slice(1), 16);
		rgb = [((v >> 16) & 255) / 255, ((v >> 8) & 255) / 255, (v & 255) / 255];
		rgbCache.set(hex, rgb);
	}
	return rgb;
}

const mod = (a: number, m: number): number => ((a % m) + m) % m;
const clamp01 = (x: number): number => (x < 0 ? 0 : x > 1 ? 1 : x);
const frac = (x: number): number => x - Math.floor(x);
const mix = (a: number, b: number, t: number): number => a + (b - a) * clamp01(t);

function hash(x: number, y: number, seed: number): number {
	let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(seed | 0, 1442695041)) | 0;
	h = Math.imul(h ^ (h >> 13), 1274126177);
	h ^= h >> 16;
	return (h & 0xffffff) / 16777215;
}

/** Smooth noise that repeats every px x py steps. */
function vnoise(x: number, y: number, px: number, py: number, seed: number): number {
	const xi = Math.floor(x);
	const yi = Math.floor(y);
	let fx = x - xi;
	let fy = y - yi;
	fx = fx * fx * (3 - 2 * fx);
	fy = fy * fy * (3 - 2 * fy);
	const x0 = mod(xi, px);
	const x1 = mod(xi + 1, px);
	const y0 = mod(yi, py);
	const y1 = mod(yi + 1, py);
	const a = mix(hash(x0, y0, seed), hash(x1, y0, seed), fx);
	const b = mix(hash(x0, y1, seed), hash(x1, y1, seed), fx);
	return mix(a, b, fy);
}

function fbm(u: number, v: number, period: number, seed: number): number {
	let sum = 0;
	let amp = 0.5;
	for (let o = 0; o < 4; o++) {
		const p = period << o;
		sum += amp * vnoise(u * p, v * p, p, p, seed + o);
		amp *= 0.5;
	}
	return sum / 0.9375;
}

const shade = (c: Rgb, k: number): Rgb => [clamp01(c[0] * k), clamp01(c[1] * k), clamp01(c[2] * k)];
const lerpRgb = (a: Rgb, b: Rgb, t: number): Rgb => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];

interface Palette {
	a: Rgb;
	b: Rgb;
	c: Rgb;
	n: number;
}

/** Planks laid in rows, every row with its own joint position and tone, the grain running along it. */
function planks(u: number, v: number, it: Palette, seed: number): Rgb {
	const rows = Math.max(2, it.n);
	const rv = v * rows;
	const row = Math.floor(rv);
	const fr = rv - row;
	const r = mod(row, rows);
	const off = hash(r, 3, seed);
	const pu = u + off;
	const fu = pu - Math.floor(pu);
	// one plank spans the whole period of a row, so both pieces of it that meet at the edge of the picture agree
	const shift = Math.floor(hash(r, 0, seed + 9) * 50);
	const tone = hash(r, 0, seed + 1);
	const baseColor = lerpRgb(it.a, it.b, tone);
	const py = rows * 24;
	const g1 = vnoise(u * 3 + shift * 3, v * py, 3, py, seed + 7);
	const g2 = vnoise(u * 9 + shift * 9, v * py * 2, 9, py * 2, seed + 13);
	const g3 = vnoise(u * 24, v * rows * 90, 24, rows * 90, seed + 21);
	const rings = 0.5 + 0.5 * Math.sin(fr * 14 + g1 * 5 + shift);
	const k = 0.84 + 0.1 * g1 + 0.08 * g2 + 0.05 * g3 + 0.07 * rings;
	let color = shade(baseColor, k);
	const knot = vnoise(u * 2 + shift, v * rows * 2, 2, rows * 2, seed + 31);
	if (knot > 0.9) color = shade(color, 0.8);
	// the dark gap between planks and a soft edge
	if (fr < 0.035 || fr > 0.965 || fu < 0.003) color = lerpRgb(color, it.c, 0.85);
	else if (fr < 0.07) color = shade(color, 0.92 + (0.08 * (fr - 0.035)) / 0.035);
	else if (fr > 0.93) color = shade(color, 1 - (0.06 * (fr - 0.93)) / 0.035);
	return color;
}

/** Square tiles with grout; checker = every other tile is the second colour. */
function tiles(u: number, v: number, it: Palette, seed: number, checker: boolean): Rgb {
	const n = Math.max(1, it.n);
	const tu = u * n;
	const tv = v * n;
	const iu = Math.floor(tu);
	const iv = Math.floor(tv);
	const fu = tu - iu;
	const fv = tv - iv;
	const grout = Math.min(0.05 * (n > 8 ? 2 : 1), 0.12);
	const baseColor = checker && mod(iu + iv, 2) !== 0 ? it.b : it.a;
	const tone = 0.96 + 0.06 * hash(mod(iu, n), mod(iv, n), seed);
	if (fu < grout || fv < grout) return shade(it.c, 0.9 + 0.2 * hash(Math.floor(u * 512), Math.floor(v * 512), seed + 2));
	const bevel = Math.min(Math.min(fu - grout, fv - grout), 0.06) / 0.06;
	const sheen = 0.5 + 0.5 * Math.sin((fu + fv) * 3.1);
	const cloud = vnoise(u * 6, v * 6, 6, 6, seed + 4);
	return shade(baseColor, tone * (0.9 + 0.07 * bevel + 0.03 * sheen + 0.05 * cloud));
}

/** Tiles or bricks laid in rows, each row shifted by half. */
function subway(u: number, v: number, it: Palette, seed: number, brick: boolean): Rgb {
	const rows = Math.max(2, it.n);
	const rv = v * rows;
	const row = Math.floor(rv);
	const fr = rv - row;
	const cols = Math.max(1, Math.floor(rows / 2));
	const pu = u * cols + mod(row, 2) * 0.5;
	const col = mod(Math.floor(pu), cols);
	const fu = pu - Math.floor(pu);
	const gv = 0.07;
	const gu = 0.035;
	if (fr < gv || fu < gu) return shade(it.c, 0.88 + 0.22 * hash(Math.floor(u * 512), Math.floor(v * 512), seed + 2));
	const bev = Math.min(Math.min(fr - gv, fu - gu) * 14, 1);
	const tone = hash(col, mod(row, rows), seed);
	let baseColor = brick ? lerpRgb(it.a, it.b, tone) : shade(it.a, 0.97 + 0.05 * tone);
	if (brick) baseColor = shade(baseColor, 0.92 + 0.14 * hash(Math.floor(u * 256), Math.floor(v * 256), seed + 5));
	return shade(baseColor, 0.9 + 0.1 * clamp01(bev));
}

/** Blocks of three short planks, every other block turned across. */
function basket(u: number, v: number, it: Palette, seed: number): Rgb {
	const m = Math.max(2, it.n);
	const bu = u * m;
	const bv = v * m;
	const iu = Math.floor(bu);
	const iv = Math.floor(bv);
	const fu = bu - iu;
	const fv = bv - iv;
	const turned = mod(iu + iv, 2) !== 0;
	const along = turned ? fv : fu;
	const across = turned ? fu : fv;
	const pw = across * 3;
	const plank = Math.floor(pw);
	const fp = pw - plank;
	const tone = hash(mod(iu, m), mod(iv, m) * 3 + plank, seed);
	let c = lerpRgb(it.a, it.b, tone);
	const grain = vnoise(turned ? across * 20 : along * 6, turned ? along * 6 : across * 20, 20, 20, seed);
	c = shade(c, 0.92 + 0.14 * grain);
	if (fp < 0.05 || fp > 0.95 || along < 0.02 || along > 0.98) c = lerpRgb(c, it.c, 0.7);
	return c;
}

/** Herringbone: planks four times longer than wide, laid in a zig-zag. */
function herring(u: number, v: number, it: Palette, seed: number): Rgb {
	const cells = 8;
	const x = u * cells;
	const y = v * cells;
	const ix = Math.floor(x);
	const iy = Math.floor(y);
	const fx = x - ix;
	const fy = y - iy;
	const diag = mod(ix + iy, 8);
	const stair = Math.floor(diag / 4);
	const step = diag % 4;
	const horizontal = stair === 0;
	const along = horizontal ? (step + fx) / 4 : (step + fy) / 4;
	const across = horizontal ? fy : fx;
	const id = mod(ix - (horizontal ? step : 0), cells) + mod(iy - (horizontal ? 0 : step), cells) * 17 + (horizontal ? 3 : 0);
	const tone = hash(id, Math.floor(id / 7), seed);
	let c = lerpRgb(it.a, it.b, tone);
	const grain = vnoise(horizontal ? u * 24 : v * 24, horizontal ? v * 80 : u * 80, 24, 80, seed);
	c = shade(c, 0.9 + 0.16 * grain);
	if (across < 0.06 || across > 0.94 || along < 0.015) c = lerpRgb(c, it.c, 0.75);
	return c;
}

function flower(u: number, v: number, cx: number, cy: number): boolean {
	const du = u - cx;
	const dv = v - cy;
	const r = Math.sqrt(du * du + dv * dv);
	const a = Math.atan2(dv, du);
	return r < 0.2 * (0.55 + 0.45 * Math.abs(Math.cos(2 * a))) || r < 0.035;
}

function dot(u: number, v: number, cx: number, cy: number, r: number): boolean {
	const du = u - cx;
	const dv = v - cy;
	return du * du + dv * dv < r * r;
}

function idSeed(id: string): number {
	let h = 5381;
	for (let i = 0; i < id.length; i++) h = ((h << 5) + h + id.charCodeAt(i)) | 0;
	return h & 0xffff;
}

function pixel(item: FinishItem, p: Palette, seed: number, u: number, v: number, size: number): Rgb {
	const px = Math.floor(u * size);
	const py = Math.floor(v * size);
	switch (item.pattern) {
		case 'planks':
			return planks(u, v, p, seed);
		case 'planksv':
			return planks(v, u, p, seed);
		case 'diagplanks':
			return planks(frac(u + v), frac(u - v), p, seed);
		case 'tiles':
			return tiles(u, v, p, seed, false);
		case 'checker':
			return tiles(u, v, p, seed, true);
		case 'subway':
			return subway(u, v, p, seed, false);
		case 'brick':
			return subway(u, v, p, seed, true);
		case 'basket':
			return basket(u, v, p, seed);
		case 'herring':
			return herring(u, v, p, seed);
		case 'stripes': {
			const t = u * p.n;
			const band = Math.floor(t) % 2 === 0;
			const weave = 0.96 + 0.04 * hash(px, py, seed);
			const ft = t - Math.floor(t);
			let c = band ? p.a : p.b;
			if (ft < 0.04 || ft > 0.96) c = lerpRgb(p.a, p.b, 0.5);
			return shade(c, weave);
		}
		case 'dots': {
			const iv = Math.floor(v * p.n);
			const off = iv % 2 === 0 ? 0 : 0.5;
			const fu = frac(u * p.n + off) - 0.5;
			const fv = frac(v * p.n) - 0.5;
			const d = Math.sqrt(fu * fu + fv * fv);
			return shade(d < 0.2 ? p.b : p.a, 0.97 + 0.03 * hash(px, py, seed));
		}
		case 'diamond': {
			const fu = frac(u * p.n);
			const fv = frac(v * p.n);
			const d = Math.abs(fu - 0.5) + Math.abs(fv - 0.5);
			const line = Math.abs(d - 0.4) < 0.035;
			const core = d < 0.1;
			return shade(line || core ? p.b : p.a, 0.97 + 0.03 * hash(px, py, seed));
		}
		case 'floral': {
			const motif = flower(u, v, 0.25, 0.25) || flower(u, v, 0.75, 0.75);
			const spot = dot(u, v, 0.75, 0.25, 0.04) || dot(u, v, 0.25, 0.75, 0.04);
			return shade(motif || spot ? p.b : p.a, 0.97 + 0.03 * hash(px, py, seed));
		}
		case 'speckle': {
			const low = fbm(u, v, 4, seed);
			let c = lerpRgb(p.a, p.b, low * 0.6);
			const h = hash(px, py, seed);
			if (h > 0.985) c = lerpRgb(c, p.b, 0.8);
			else if (h < 0.01) c = shade(c, 1.12);
			return c;
		}
		case 'marble': {
			const warp = fbm(u, v, 3, seed);
			const vein = Math.abs(Math.sin((u * 2 + v * 1 + warp * 2.2) * Math.PI * 2));
			const line = Math.pow(1 - vein, 14);
			const cloud = fbm(u, v, 5, seed + 11);
			const c = lerpRgb(p.a, shade(p.a, 0.93), cloud);
			return lerpRgb(c, p.b, line * 0.8);
		}
		default: {
			// concrete
			const n1 = fbm(u, v, 6, seed);
			return shade(lerpRgb(p.a, p.b, n1), 0.95 + 0.1 * hash(px, py, seed));
		}
	}
}

/** Fine grain over everything: pores, plaster, glaze. */
function micro(c: Rgb, item: FinishItem, x: number, y: number, size: number): Rgb {
	const n = hash(x, y, 77);
	const soft = vnoise((x / size) * 32, (y / size) * 32, 32, 32, 5);
	const amount = item.gloss > 0.5 ? 0.025 : 0.05;
	return shade(c, 1 + (n - 0.5) * amount + (soft - 0.5) * amount * 1.5);
}

/**
 * RGBA pixels of a finish picture, size x size, the top row first (as a canvas wants them). The picture
 * repeats without a seam. A plain finish is a flat colour.
 */
export function finishPixels(item: FinishItem, size: number): Uint8ClampedArray {
	const out = new Uint8ClampedArray(size * size * 4);
	const palette: Palette = { a: finishRgb(item.a), b: finishRgb(item.b), c: finishRgb(item.c), n: item.n };
	const seed = idSeed(item.id);
	for (let y = 0; y < size; y++) {
		const row = size - 1 - y; // Unity pictures start at the bottom row
		for (let x = 0; x < size; x++) {
			const c = item.plain
				? palette.a
				: micro(pixel(item, palette, seed, (x + 0.5) / size, (y + 0.5) / size, size), item, x, y, size);
			const o = (row * size + x) * 4;
			out[o] = Math.round(c[0] * 255);
			out[o + 1] = Math.round(c[1] * 255);
			out[o + 2] = Math.round(c[2] * 255);
			out[o + 3] = 255;
		}
	}
	return out;
}

const canvases = new Map<string, HTMLCanvasElement>();

/** The picture of a finish drawn on a canvas, made once per size (a flat colour for paint). `preview` = a small card picture. */
export function finishCanvas(item: FinishItem, preview = 0): HTMLCanvasElement {
	const size = item.plain ? 8 : preview > 0 ? preview : 512;
	const key = `${item.id}:${size}`;
	const cached = canvases.get(key);
	if (cached) return cached;
	const canvas = document.createElement('canvas');
	canvas.width = size;
	canvas.height = size;
	const context = canvas.getContext('2d')!;
	const data = context.createImageData(size, size);
	data.data.set(finishPixels(item, size));
	context.putImageData(data, 0, 0);
	canvases.set(key, canvas);
	return canvas;
}

const previews = new Map<string, string>();

/** A data URL of the small card picture of a finish. */
export function finishPreviewUrl(item: FinishItem): string {
	let url = previews.get(item.id);
	if (!url) {
		url = finishCanvas(item, 96).toDataURL();
		previews.set(item.id, url);
	}
	return url;
}
