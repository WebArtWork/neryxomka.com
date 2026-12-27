/**
 * A 360° photo tour of a property: equirectangular panoramas (2:1) linked by arrows on the floor, like the
 * virtual tour of demchukdenys.com. Stored in the property's vroom_listings document (field `tour`), so it
 * is shared exactly like the 3D view: public, or private for the owner and the same list of viewers.
 */

/** An arrow in a panorama: it leads to scene `to` and lies at `yaw` degrees (0 = the panorama centre, clockwise). */
export interface TourLink {
	to: string;
	yaw: number;
}

export interface TourScene {
	id: string;
	title: string;
	/** the panorama, WebP, uploaded to Cloudflare (container Neryxomka) */
	src: string;
	/** a small preview of it */
	thumb: string;
	links: TourLink[];
}

export interface PropertyTour {
	scenes: TourScene[];
	/** the scene the tour opens with (else the first one) */
	startId: string | null;
	updatedAt: number;
}

export const emptyTour = (): PropertyTour => ({ scenes: [], startId: null, updatedAt: 0 });

export const normalizeYaw = (yaw: number): number => ((Math.round(yaw) % 360) + 360) % 360;

/** Links without a way back: after following them the viewer does not know which way to face. */
export function oneWayLinks(tour: PropertyTour): { from: TourScene; to: TourScene }[] {
	const byId = new Map(tour.scenes.map((scene) => [scene.id, scene]));
	return tour.scenes.flatMap((from) =>
		from.links
			.filter((link) => !byId.get(link.to)?.links.some((back) => back.to === from.id))
			.flatMap((link) => {
				const to = byId.get(link.to);
				return to ? [{ from, to }] : [];
			}),
	);
}
