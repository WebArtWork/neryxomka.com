/**
 * Lays the networks out by itself from the plan (rooms and their names, doors, windows) and keeps them in step
 * with it. Ported from ApartmentWallBuilder.AutoInfra.cs (GenerateInfra, InfRepair, InfraSync, RenderInfra) and
 * ApartmentWallBuilder.Networks.cs (the ready layout of the 3A plan). Rules followed (DBN / PUE, simplified):
 * the panel in the hall by the entrance door; a lamp in the middle of every room; a switch by the door (for a
 * bathroom: outside it); sockets about one per 6 m2, at least 4 in the kitchen, one in a bathroom, not closer
 * than 0.5 m to a door or to the gas cooker. Water: a riser in every wet room with the points grouped around it.
 * Heating: a radiator under every window of a heated room. Ventilation: an exhaust grille in the kitchen and the
 * bathrooms. Gas: only in the kitchen, the cooker away from the door and the window. Low voltage: the board
 * next to the panel.
 */
import { Vec2, Vec3, distance } from './vroom-geometry';
import { VroomBuilding, VroomInfraItem, VroomProject } from './vroom.interface';
import {
	InfraPlan,
	InfraSpot,
	V3,
	analyzePlan,
	chain,
	dDoor,
	dWin,
	elbow,
	isBedroom,
	isFree,
	isWallMounted,
	itemPoint,
	itemPose,
	leafZone,
	planHasDoorAndWindow,
	planMatches3A,
	planSignature,
	poly,
	roomLabel,
	roomOfItem,
	wallFace,
} from './vroom-infra-plan';
import { infraDef, newInfraItem } from './vroom-infra';

const v2 = (x: number, z: number): Vec2 => ({ x, z });
const NEG = Number.NEGATIVE_INFINITY;
const dist = distance;

export interface AutoInfraResult {
	items: VroomInfraItem[];
	report: string;
}

// ------------------------------------------------------------------ laying out

export function generateInfra(plan: InfraPlan): AutoInfraResult {
	const items: VroomInfraItem[] = [];
	let nextId = 1;
	const add = (kind: string, p: Vec2, n: Vec2, h = -1, w = 0): VroomInfraItem => {
		const it = newInfraItem(nextId++, kind, p, n, h, w);
		items.push(it);
		return it;
	};

	const nr = plan.rooms.length;
	const kindOf = (r: number) => plan.rooms[r].kind;
	const spots = plan.spots;
	const doors = plan.doors;
	const warn: string[] = [];
	let nSockets = 0, nLamps = 0, nSwitches = 0, nRadiators = 0, nVents = 0, nWater = 0, nLow = 0;

	const used: Vec2[][] = plan.rooms.map(() => []);
	const dUsed = (r: number, p: Vec2): number => {
		let m = 3;
		for (const u of used[r]) m = Math.min(m, dist(u, p));
		return m;
	};
	const free = (p: Vec2, door: number, win: number) => isFree(plan, p, door, win);

	const pick = (room: number, score: (s: InfraSpot) => number): InfraSpot | null => {
		if (room < 0 || room >= nr) return null;
		let best: InfraSpot | null = null;
		let bv = NEG;
		for (const s of spots[room]) {
			const v = score(s);
			if (v === NEG) continue;
			if (!best || v > bv) {
				bv = v;
				best = s;
			}
		}
		return best;
	};

	// ---- the entrance and the electrical panel room
	let entrance = -1;
	let panelRoom = -1;
	for (let di = 0; di < doors.length; di++) {
		const d = doors[di];
		if (d.window || !d.exterior || d.ra >= 0 === d.rb >= 0) continue;
		entrance = di;
		panelRoom = d.ra >= 0 ? d.ra : d.rb;
		break;
	}
	if (panelRoom < 0) {
		for (let r = 0; r < nr && panelRoom < 0; r++) if (kindOf(r) === 'hall') panelRoom = r;
		if (panelRoom < 0) {
			let big = 0;
			for (let r = 0; r < nr; r++) {
				if (kindOf(r) !== 'bath' && kindOf(r) !== 'balcony' && plan.rooms[r].area > big) {
					big = plan.rooms[r].area;
					panelRoom = r;
				}
			}
		}
		warn.push(`Вхідних дверей не знайдено: щит поставлено в «${panelRoom >= 0 ? roomLabel(plan, panelRoom) : 'поза приміщеннями'}».`);
	}

	const lamp = plan.rooms.map((r) => r.point);
	const gasAvoid: Vec2[] = [];

	// ============================================================ gas: only in the kitchen
	let kitchens = 0;
	for (let k = 0; k < nr; k++) {
		if (kindOf(k) !== 'kitchen') continue;
		kitchens++;
		const hasWindow = doors.some((d) => d.window && (d.ra === k || d.rb === k) && d.ra >= 0 !== d.rb >= 0);
		if (!hasWindow) warn.push(`На кухні «${roomLabel(plan, k)}» немає вікна: для газу потрібне вікно з кватиркою.`);

		const cooker = pick(k, (s) => (!free(s.p, 0.8, 0.6) || s.corner ? NEG : Math.min(dDoor(plan, s.p), 3) + Math.min(dWin(plan, s.p), 3)));
		if (!cooker) {
			warn.push(`Для плити на кухні «${roomLabel(plan, k)}» немає вільної стіни: газ не прокладено.`);
			continue;
		}
		const riser = pick(k, (s) => (!free(s.p, 0.5, 0.3) ? NEG : -Math.abs(dist(s.p, cooker.p) - 1.2)));
		add('cooker', cooker.p, cooker.n);
		gasAvoid.push(cooker.p);
		used[k].push(cooker.p);
		if (riser) {
			add('gasriser', riser.p, riser.n);
			gasAvoid.push(riser.p);
			used[k].push(riser.p);
		}
	}
	if (kitchens === 0) warn.push('Кухні немає (назвіть кімнату «Кухня»): газ не прокладено.');

	// ============================================================ water: a riser in every wet room, the points around it
	const wet: number[] = [];
	for (let r = 0; r < nr; r++) if (kindOf(r) === 'bath' || kindOf(r) === 'kitchen') wet.push(r);
	const waterRiser = new Map<number, InfraSpot>();
	for (const room of wet) {
		const rs = pick(room, (s) => {
			if (!free(s.p, 0.7, 0.6)) return NEG;
			let dn = 99;
			for (const o of wet) {
				if (o === room) continue;
				for (const t of spots[o]) dn = Math.min(dn, dist(s.p, t.p));
			}
			if (dn >= 99) dn = 0;
			return -dn + (s.corner ? 0.6 : 0);
		});
		if (!rs) {
			warn.push(`Для стояка в «${roomLabel(plan, room)}» немає місця.`);
			continue;
		}
		waterRiser.set(room, rs);
		used[room].push(rs.p);
		add('wriser', rs.p, rs.n);
		nWater++;

		const name = (plan.rooms[room].name ?? '').toLowerCase();
		if (kindOf(room) === 'bath') {
			const toilet = name.includes('санвуз') || name.includes('туалет') || name.includes('wc');
			const bath = name.includes('ван') || name.includes('душ') || name.includes('санвуз');
			const washer = name.includes('ван');
			const fixtures: string[] = [];
			if (toilet) fixtures.push('toilet');
			fixtures.push('basin');
			if (bath) fixtures.push('bath');
			if (washer) fixtures.push('washer');
			for (const f of fixtures) {
				const fs = pick(room, (s) => (!free(s.p, 0.6, 0) || dUsed(room, s.p) < 0.8 ? NEG : -dist(s.p, rs.p)));
				if (!fs) {
					warn.push(`У «${roomLabel(plan, room)}» не вистачило місця для «${infraDef(f).label}».`);
					continue;
				}
				used[room].push(fs.p);
				add(f, fs.p, fs.n);
			}
		} else {
			// kitchen: the sink (best under the window, away from the cooker) and the dishwasher next to it
			const sink = pick(room, (s) => {
				if (!free(s.p, 0.7, 0) || dUsed(room, s.p) < 1.0) return NEG;
				for (const g of gasAvoid) if (dist(s.p, g) < 1.0) return NEG;
				return -dist(s.p, rs.p) - 0.5 * Math.min(dWin(plan, s.p), 3);
			});
			if (sink) {
				used[room].push(sink.p);
				add('sink', sink.p, sink.n);
				const dish = pick(room, (s) => {
					const d = dist(s.p, sink.p);
					return !free(s.p, 0.6, 0) || d < 0.6 || d > 1.4 || dUsed(room, s.p) < 0.5 ? NEG : -d;
				});
				if (dish) {
					used[room].push(dish.p);
					add('dishwasher', dish.p, dish.n);
				}
			} else warn.push(`На кухні «${roomLabel(plan, room)}» немає місця для мийки.`);
		}
	}
	if (wet.length === 0) warn.push('Немає кухні чи санвузла: воду не прокладено.');

	// ============================================================ electrical
	let panel: InfraSpot | null = null;
	if (panelRoom >= 0) {
		const entrancePoint = entrance >= 0 ? doors[entrance].mid : plan.rooms[panelRoom].point;
		panel = pick(panelRoom, (s) => (!free(s.p, 0.45, 0.5) ? NEG : -dist(s.p, entrancePoint)));
	}

	if (!panel) warn.push('Для електрощита немає місця.');
	else {
		used[panelRoom].push(panel.p);
		add('panel', panel.p, panel.n);

		for (let r = 0; r < nr; r++) {
			const room = r;
			add('lamp', lamp[r], v2(0, 0));
			nLamps++;

			// the switch: by the door (for a bathroom: outside it)
			const toPanel = chain(plan, r, panelRoom);
			let swDoor = -1;
			let swRoom = r;
			if (r === panelRoom) swDoor = entrance;
			else if (toPanel && toPanel.length > 0) {
				swDoor = toPanel[0].door;
				if (kindOf(r) === 'bath') swRoom = toPanel[0].room;
			}

			if (swDoor >= 0 && kindOf(r) !== 'balcony') {
				const dm = doors[swDoor].mid;
				const sw = pick(swRoom, (s) => (!free(s.p, 0.25, 0.3) ? NEG : -dist(s.p, dm)));
				if (sw) {
					add('switch', sw.p, sw.n);
					used[swRoom].push(sw.p);
					nSwitches++;
				}
			} else if (r !== panelRoom && toPanel === null) warn.push(`До «${roomLabel(plan, r)}» немає дверей: лінію не прокладено.`);

			// the sockets
			const area = plan.rooms[r].area;
			let count: number;
			let height: number;
			switch (kindOf(r)) {
				case 'kitchen': count = Math.min(Math.max(Math.ceil(area / 3), 4), 7); height = 1.1; break;
				case 'bath': count = 1; height = 1.2; break;
				case 'balcony': count = 1; height = 1.1; break;
				case 'hall': count = 2; height = 0.3; break;
				default: count = Math.min(Math.max(Math.ceil(area / 6), 3), 8); height = 0.3; break;
			}

			for (let k = 0; k < count; k++) {
				const so = pick(room, (s) => {
					if (!free(s.p, 0.5, 0.3)) return NEG;
					if (kindOf(room) === 'bath') for (const w of items) if (w.net === 1 && dist(s.p, itemPoint(w)) < 0.7) return NEG; // not near water
					for (const g of gasAvoid) if (dist(s.p, g) < 0.5) return NEG;
					return Math.min(dUsed(room, s.p), 2.5);
				});
				if (!so) break;
				used[room].push(so.p);
				add('socket', so.p, so.n, height);
				nSockets++;
			}
		}
	}

	// ============================================================ heating and ventilation
	let heatRoom = -1;
	let heat: InfraSpot | null = null;
	for (const r of wet) {
		const wr = waterRiser.get(r);
		if (kindOf(r) !== 'bath' || !wr) continue;
		const h = pick(r, (s) => (!free(s.p, 0.5, 0.3) || dUsed(r, s.p) < 0.4 ? NEG : -Math.abs(dist(s.p, wr.p) - 0.7)));
		if (h) {
			heat = h;
			heatRoom = r;
			break;
		}
	}

	// no bathroom to take it: the riser goes to the kitchen, then a hall, then a living room, and a bedroom last of all
	for (let pass = 0; pass < 4 && heatRoom < 0; pass++) {
		for (let r = 0; r < nr && heatRoom < 0; r++) {
			const sleeping = isBedroom(plan.rooms[r].name);
			const k = kindOf(r);
			const rank = k === 'kitchen' ? 0 : k === 'hall' ? 1 : k === 'room' && !sleeping ? 2 : k === 'room' ? 3 : -1;
			if (rank !== pass) continue;
			const from = panel ? panel.p : plan.rooms[r].point;
			const h = pick(r, (s) => (!free(s.p, 0.5, 0.3) || dUsed(r, s.p) < 0.5 || (panel && dist(s.p, from) < 1) ? NEG : -dist(s.p, from)));
			if (h) {
				heat = h;
				heatRoom = r;
			}
		}
	}

	if (heatRoom >= 0 && heat) {
		used[heatRoom].push(heat.p);
		add('hriser', heat.p, heat.n);
		for (const d of doors) {
			if (!d.window || d.ra >= 0 === d.rb >= 0) continue;
			const r = d.ra >= 0 ? d.ra : d.rb;
			if (kindOf(r) === 'balcony') continue;
			const inward = d.ra >= 0 ? d.n : v2(-d.n.x, -d.n.z);
			const width = Math.min(Math.max(d.width * 0.75, 0.6), 1.6);
			add('radiator', v2(d.mid.x + inward.x * 0.14, d.mid.z + inward.z * 0.14), inward, -1, width);
			nRadiators++;
			if (kindOf(r) === 'room') nVents++;
		}

		if (kindOf(heatRoom) === 'bath') {
			const hs = heat;
			const hr = heatRoom;
			const rail = pick(heatRoom, (s) => (!free(s.p, 0.5, 0) || dUsed(hr, s.p) < 0.6 ? NEG : -dist(s.p, hs.p)));
			if (rail) {
				used[heatRoom].push(rail.p);
				add('towel', rail.p, rail.n);
				nRadiators++;
			}
		}
	} else warn.push('Не вдалося поставити стояк опалення.');

	// exhaust: the kitchen and the bathrooms, near the shaft (by the water riser)
	for (const room of wet) {
		const wr = waterRiser.get(room);
		const near = wr ? wr.p : plan.rooms[room].point;
		const vent = pick(room, (s) => (!free(s.p, 0.5, 0.4) || dUsed(room, s.p) < 0.3 ? NEG : -dist(s.p, near)));
		if (!vent) continue;
		used[room].push(vent.p);
		add('vent', vent.p, vent.n);
		nVents++;
	}

	// ============================================================ low voltage: the board by the panel, points in the living rooms and the kitchen
	if (panel) {
		const ps = panel;
		const board = pick(panelRoom, (s) => (!free(s.p, 0.35, 0.5) || dist(s.p, ps.p) < 0.5 ? NEG : -dist(s.p, ps.p)));
		if (board) {
			used[panelRoom].push(board.p);
			add('board', board.p, board.n);
			for (let r = 0; r < nr; r++) {
				if (kindOf(r) !== 'room' && kindOf(r) !== 'kitchen') continue;
				const room = r;
				const t = pick(room, (s) => (!free(s.p, 0.5, 0.4) ? NEG : dDoor(plan, s.p) + 0.2 * Math.min(dUsed(room, s.p), 2)));
				if (!t) continue;
				if (chain(plan, panelRoom, r) === null) continue;
				add('lvpoint', t.p, t.n, kindOf(r) === 'kitchen' ? 1.5 : 0.4);
				used[r].push(t.p);
				nLow++;
			}
		}
	}

	const parts = [
		`Прокладено за правилами: ${nSockets} розеток, ${nLamps} світильників, ${nSwitches} вимикачів;`,
		`${nWater} водяних стояків;`,
		`${nRadiators} радіаторів, ${nVents} вентиляційних точок;`,
		`${nLow} слабкострумових точок.`,
		...warn,
	];
	return { items, report: parts.join(' ') };
}

// ------------------------------------------------------------------ repairing a layout after the plan changed

/** Moves the sockets, switches and boards that stand in the doorway or where a door leaf opens to the nearest good place of the same room. */
export function repairInfra(plan: InfraPlan, source: VroomInfraItem[]): { items: VroomInfraItem[]; moved: boolean } {
	const items = source.map((i) => ({ ...i }));
	let moved = false;
	for (const it of items) {
		if (!['socket', 'switch', 'lvpoint', 'panel', 'board'].includes(it.kind)) continue;
		const p = itemPoint(it);
		if (!leafZone(plan, p) && dDoor(plan, p) >= 0.2) continue;
		const room = roomOfItem(plan, it);
		if (room < 0 || room >= plan.spots.length) continue;
		const door = it.kind === 'switch' ? 0.25 : it.kind === 'panel' ? 0.45 : 0.5;
		let best = Infinity;
		let bs: InfraSpot | null = null;
		for (const s of plan.spots[room]) {
			if (!isFree(plan, s.p, door, 0.3)) continue;
			const crowded = items.some((o) => o !== it && o.net === it.net && roomOfItem(plan, o) === room && dist(itemPoint(o), s.p) < 0.4);
			if (crowded) continue;
			const d = (s.p.x - p.x) ** 2 + (s.p.z - p.z) ** 2;
			if (d < best) {
				best = d;
				bs = s;
			}
		}
		if (!bs) continue;
		it.x = bs.p.x;
		it.z = bs.p.z;
		it.nx = bs.n.x;
		it.nz = bs.n.z;
		moved = true;
	}
	return { items, moved };
}

// ------------------------------------------------------------------ the project follows the plan

/** The pieces that are drawn: the project's own in mode 1, the ready layout in mode 0 when the plan is the 3A one. */
export function effectiveInfra(project: VroomProject): VroomInfraItem[] {
	if (project.infraMode === 1) return project.infra;
	if (project.infraMode === 0 && planMatches3A(project)) return readyInfra3A(analyzePlan(project));
	return [];
}

/**
 * Brings the networks in step with the plan. Returns the new project when something changed (never when the plan
 * is the one the networks were laid out for), or null. Pieces edited by hand are never laid out again: only the
 * ones the new plan blocks are moved.
 */
export function syncInfra(project: VroomProject): VroomProject | null {
	const plan = analyzePlan(project);
	if (!project.closed || !plan || plan.rooms.length === 0) return null;
	const auto = project.infraMode === 1 || (project.infraMode === 0 && !planMatches3A(project));
	if (!auto) return null;
	const sig = planSignature(project, plan);
	if (sig === project.infraSig) return null;
	const first = project.infraSig.length === 0;
	const next: VroomProject = { ...project, infraSig: sig, infraMode: 1 };

	if (project.infraManual && !first) {
		next.infra = repairInfra(plan, project.infra).items;
		return next;
	}
	if (!planHasDoorAndWindow(project)) {
		// too little to lay out again: keep what is there, clear of the doors
		next.infra = repairInfra(plan, project.infra).items;
		return next;
	}
	next.infraManual = false;
	next.infra = generateInfra(plan).items;
	return next;
}

/**
 * The building with the networks of every floor in step with its plan, or the same object when nothing changed.
 * Floors that were never laid out are left alone.
 */
export function syncBuildingInfra(building: VroomBuilding): VroomBuilding {
	const floors = building.floors.map((floor) => (floor.infraSig.length > 0 ? (syncInfra(floor) ?? floor) : floor));
	return floors.some((floor, i) => floor !== building.floors[i]) ? { ...building, floors } : building;
}

/** "Lay out automatically": every network from the plan, replacing what was there. */
export function autoInfrastructure(project: VroomProject): { project: VroomProject; message: string } | { error: string } {
	const plan = analyzePlan(project);
	if (!project.closed || !plan || plan.rooms.length === 0) return { error: 'Спочатку накресліть замкнений контур і стіни квартири.' };
	const result = generateInfra(plan);
	return {
		project: { ...project, infraMode: 1, infraManual: false, infraSig: planSignature(project, plan), infra: result.items },
		message: result.report,
	};
}

// ------------------------------------------------------------------ the ready layout of the 3A plan

type Ready = [kind: string, x: number, z: number, h?: number, w?: number];

// by the hand-drawn layout of Networks.cs (BuildReadyNetworks): the panel in the hall, sockets and lamps, the risers
// of the bathroom, the WC and the kitchen, radiators, grilles, the gas riser and cooker, the low voltage board
const READY_3A: Ready[] = [
	['panel', 8.6, 0.12, 1.6],
	['board', 9.4, 0.12, 1.6],
	// sockets: living room, bedroom 1, bedroom 2, kitchen, bathroom, WC, hall
	['socket', 0.2, 2.0], ['socket', 0.2, 0.6], ['socket', 3.0, 0.2], ['socket', 5.0, 3.9],
	['socket', -0.7, 6.0], ['socket', 2.0, 8.0], ['socket', 5.9, 7.0],
	['socket', 6.4, 5.0], ['socket', 9.8, 6.0], ['socket', 8.0, 8.0],
	['socket', 10.2, 5.5, 1.1], ['socket', 12.7, 5.0, 1.1], ['socket', 12.7, 3.2, 1.1], ['socket', 11.0, 7.9, 1.1],
	['socket', 6.9, 1.8, 1.2], ['socket', 11.0, 0.3, 1.2], ['socket', 7.0, 3.5],
	['lamp', 2.6, 3.3], ['lamp', 1.5, 6.0], ['lamp', 7.3, 6.0], ['lamp', 11.2, 5.5], ['lamp', 6.0, 1.6], ['lamp', 11.0, 1.0], ['lamp', 7.5, 3.9],
	// water
	['wriser', 7.0, 2.6], ['bath', 5.5, 0.4], ['basin', 6.4, 1.3],
	['wriser', 10.1, 1.6], ['toilet', 11.5, 0.4], ['basin', 11.8, 1.0],
	['sink', 12.6, 6.2],
	// heating and ventilation
	['radiator', 2.5, 0.18, 0.4, 1.0], ['radiator', 3.0, 7.9, 0.4, 1.0], ['radiator', 7.8, 7.9, 0.4, 1.0],
	['radiator', 11.2, 7.9, 0.4, 1.0], ['radiator', 6.8, 3.9, 0.4, 1.0],
	['vent', 6.2, 1.4], ['vent', 11.2, 1.0], ['vent', 12.3, 3.6],
	// gas
	['gasriser', 12.55, 2.2], ['cooker', 12.4, 3.2],
	// low voltage
	['lvpoint', 2.0, 3.7], ['lvpoint', 3.0, 6.4], ['lvpoint', 7.8, 6.4], ['lvpoint', 11.0, 5.0],
];

/** The hand-drawn layout of the 3A plan as pieces: wall fittings are put on the nearest wall of the plan. */
export function readyInfra3A(plan: InfraPlan | null): VroomInfraItem[] {
	const clamp = (v: number, a: number, b: number) => Math.min(Math.max(v, a), b);
	return READY_3A.map(([kind, x, z, h, w], index) => {
		const def = infraDef(kind);
		const p = v2(clamp(x, -0.75, 12.3), clamp(z, 0.12, 7.35));
		let n = v2(0, 0);
		let at = p;
		if (plan && isWallMounted(kind)) {
			const f = wallFace(plan, p);
			if (f) {
				at = f.face;
				n = f.normal;
			}
		}
		const it = newInfraItem(index + 1, kind, at, n, h ?? def.h, w ?? 0);
		return it;
	});
}

// ------------------------------------------------------------------ the cables and pipes

/** A line of a network: a cable or a pipe, drawn from the pieces (so moving a piece moves its lines). */
export interface InfraRun {
	net: number;
	/** metres, as Unity: doubled when drawn */
	thickness: number;
	hot: boolean;
	pts: Vec3[];
}

/** The cables and pipes between the pieces: lamps to the panel through the doors, points to their risers and boards. */
export function infraRuns(plan: InfraPlan, items: VroomInfraItem[]): InfraRun[] {
	const runs: InfraRun[] = [];
	const CEIL = 2.5;
	const draw = (net: number, thickness: number, pts: Vec3[], hot = false) => runs.push({ net, thickness, hot, pts });
	const panel = items.find((i) => i.kind === 'panel');
	const panelRoom = panel ? roomOfItem(plan, panel) : -1;
	const lampOfRoom = new Map<number, VroomInfraItem>();
	for (const it of items) {
		if (it.kind !== 'lamp') continue;
		const r = roomOfItem(plan, it);
		if (r >= 0 && !lampOfRoom.has(r)) lampOfRoom.set(r, it);
	}

	const nearest = (kind: string, from: VroomInfraItem): VroomInfraItem | null => {
		let best: VroomInfraItem | null = null;
		let bd = Infinity;
		const room = roomOfItem(plan, from);
		for (const it of items) {
			if (it.kind !== kind) continue;
			const d = dist(itemPoint(it), itemPoint(from)) + (roomOfItem(plan, it) === room ? 0 : 100);
			if (d < bd) {
				bd = d;
				best = it;
			}
		}
		return best;
	};

	// where the cable of a point of a room comes from: the lamp of that room, else the panel through the doors
	const feed = (r: number): { start: Vec2; steps: { door: number; room: number }[] | null } | null => {
		const l = lampOfRoom.get(r);
		if (l) return { start: itemPoint(l), steps: null };
		if (!panel) return null;
		const steps = chain(plan, panelRoom, r);
		return steps ? { start: itemPoint(panel), steps } : null;
	};

	for (const it of items) {
		const { p } = itemPose(plan, it);
		const room = roomOfItem(plan, it);
		switch (it.kind) {
			case 'panel': {
				draw(0, 0.035, [V3(p, it.h + 0.3), V3(p, CEIL)]);
				const pl = lampOfRoom.get(room);
				if (pl) draw(0, 0.035, poly(plan, p, null, itemPoint(pl), CEIL));
				break;
			}
			case 'lamp': {
				if (!panel || room < 0) break;
				const first = lampOfRoom.get(room);
				if (first && first !== it) {
					draw(0, 0.035, poly(plan, itemPoint(first), null, p, CEIL));
					break;
				}
				if (room === panelRoom) break; // drawn from the panel
				const steps = chain(plan, panelRoom, room);
				if (!steps || steps.length === 0) break;
				const parent = steps.length >= 2 ? steps[steps.length - 2].room : panelRoom;
				const pl = lampOfRoom.get(parent);
				const from = pl ? itemPoint(pl) : itemPoint(panel);
				draw(0, 0.035, poly(plan, from, steps.slice(-1), p, CEIL));
				break;
			}
			case 'switch':
			case 'socket': {
				const f = room >= 0 ? feed(room) : null;
				if (f) draw(0, 0.02, [...poly(plan, f.start, f.steps, p, CEIL), V3(p, it.h)]);
				break;
			}
			case 'toilet': case 'basin': case 'bath': case 'washer': case 'sink': case 'dishwasher': {
				const riser = nearest('wriser', it);
				if (!riser) break;
				const hot = it.kind === 'basin' || it.kind === 'bath' || it.kind === 'sink';
				const rr = roomOfItem(plan, riser);
				for (const h of hot ? [0.2, 0.4] : [0.2]) {
					const rp = itemPoint(riser);
					const pipe =
						rr === room
							? [V3(rp, h), V3(elbow(plan, room, rp, p), h), V3(p, h)]
							: poly(plan, rp, chain(plan, rr, room), p, h);
					draw(1, 0.05, pipe, h > 0.3);
				}
				break;
			}
			case 'radiator':
			case 'towel': {
				const hs = nearest('hriser', it);
				if (hs) draw(2, 0.04, poly(plan, itemPoint(hs), chain(plan, roomOfItem(plan, hs), room), p, 0.15));
				break;
			}
			case 'vent':
				draw(2, 0.12, [V3(p, it.h), V3(p, 2.8)]);
				break;
			case 'cooker': {
				const gr = nearest('gasriser', it);
				if (!gr) break;
				const rp = itemPoint(gr);
				const grRoom = roomOfItem(plan, gr);
				const pts =
					grRoom === room
						? [V3(rp, 2.2), V3(elbow(plan, room, rp, p), 2.2), V3(p, 2.2), V3(p, it.h)]
						: [...poly(plan, rp, chain(plan, grRoom, room), p, 2.2), V3(p, it.h)];
				draw(3, 0.05, pts);
				break;
			}
			case 'board':
				draw(4, 0.025, [V3(p, it.h + 0.2), V3(p, 2.4)]);
				break;
			case 'lvpoint': {
				const bd = nearest('board', it);
				if (bd) draw(4, 0.025, [...poly(plan, itemPoint(bd), chain(plan, roomOfItem(plan, bd), room), p, 2.4), V3(p, it.h)]);
				break;
			}
		}
	}
	return runs;
}
