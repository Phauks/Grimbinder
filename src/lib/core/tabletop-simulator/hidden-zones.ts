/**
 * The hidden zones of a Tabletop Simulator table, as hidden areas of ours
 * (core/open-table/hidden-areas.ts). There, a zone hides what is in it from everyone but one
 * colour, or from that colour alone
 * (https://kb.tabletopsimulator.com/game-tools/zone-tools/#hidden-zone). Ours is seen from that
 * colour's place. One of a colour with no hand, which is often its game master's, is seen by nobody
 * until someone at the table opens it, as nobody here is known to be that colour.
 */
import type { Seers } from '../open-table/hidden-areas.ts';
import { handsOf, placeIn, seatsIn, transformOf, within, wrap, type Place } from './lying.ts';
import { objects, type Json } from './save-json.ts';

export interface HiddenZone {
	at: Place;
	width: number;
	depth: number;
	/** Degrees clockwise, under 180. */
	angle: number;
	seers: Seers;
}

/** A zone that ends lower than this is kept under the table, where no piece is in it. */
const TABLE_TOP = 0.5;

export function hiddenZones(json: Json): HiddenZone[] {
	const hands = handsOf(json);
	const seats = seatsIn(hands);
	return objects(json.ObjectStates).flatMap((save): HiddenZone[] => {
		if (save.Name !== 'FogOfWarTrigger') return [];
		const from = transformOf(save);
		const at = placeIn(from, 'pos', 0);
		const scale = placeIn(from, 'scale', 1);
		const [width, height, depth] = [scale.x, scale.y, scale.z].map(Math.abs);
		if (!width || !depth || at.y + height / 2 < TABLE_TOP) return [];
		const own = hands.filter(({ color }) => color === save.FogColor);
		// Our hands are hidden already.
		if (own.some((hand) => within(at, hand))) return [];
		const place = seats.findIndex(({ color }) => color === save.FogColor);
		const places = place < 0 ? {} : { places: [place] };
		const but = save.FogReverseHiding === true;
		// From a colour nobody is, it hides nothing.
		if (but && place < 0) return [];
		const turned = Math.round(wrap(placeIn(from, 'rot', 0).y)) % 180;
		const upright = turned === 90;
		return [
			{
				at,
				width: upright ? depth : width,
				depth: upright ? width : depth,
				angle: upright ? 0 : turned,
				seers: { ...places, ...(but ? { but } : {}) }
			}
		];
	});
}
