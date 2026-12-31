/**
 * A shared grimoire without the pictures its script holds (Trevor, 2026-12-31: "should have
 * parity, all users should get same files"). It is sent again on every change, so one too large to
 * send with those pictures names their places in the room's script instead, which every device in
 * the room has already, and the device it reaches puts them back.
 */
import { isSafeDataPicture } from '#lib/core/art/picture-size.ts';
import type { Script } from '#lib/core/data/index.ts';
import { scriptPictures } from './own-files.ts';
import { MAX_GRIMOIRE_BYTES, type SharedGrimoire } from './shared-grimoire.ts';

const PLACE = /^room-picture:(\d+)$/;

export interface PicturePlaces {
	/** Each picture the game's script holds, with its place in the script the room was sent. */
	at: ReadonlyMap<string, string>;
	/** The room was sent some as plainer pictures than the game has: a grimoire always uses those. */
	redrawn: boolean;
}

export const NO_PLACES: PicturePlaces = { at: new Map(), redrawn: false };

/** The places of `script`'s pictures in `sent`, the same script as the room has it. */
export function picturePlaces(script: Script, sent: Script): PicturePlaces {
	const [pictures, theirs] = [scriptPictures(script), scriptPictures(sent)];
	// Too large for a room with its pictures (`scriptToSend`): there is nowhere to find them.
	if (theirs.length !== pictures.length) return NO_PLACES;
	const held = [...pictures.entries()].filter(([, p]) => p.startsWith('data:'));
	return {
		at: new Map(held.map(([i, p]) => [p, `room-picture:${i}`])),
		redrawn: held.some(([i, p]) => theirs[i] !== p)
	};
}

/** `value` with every text in it changed by `change`; one it gives nothing for is left out. */
function changed(value: unknown, change: (text: string) => string | undefined): unknown {
	if (typeof value === 'string') return change(value);
	if (Array.isArray(value))
		return value
			.map((v) => changed(v, change))
			.filter((v, i) => v !== undefined || value[i] === undefined);
	if (typeof value !== 'object' || value === null) return value;
	return Object.fromEntries(
		Object.entries(value).flatMap(([key, v]) => {
			const now = changed(v, change);
			return now === undefined ? [] : [[key, now]];
		})
	);
}

/** `grimoire` as it is sent: with the script's pictures named by their places when it has to be. */
export function grimoireToSend(
	grimoire: SharedGrimoire,
	{ at, redrawn }: PicturePlaces
): SharedGrimoire {
	// Room for the message around it.
	const fits = () => JSON.stringify(grimoire).length < MAX_GRIMOIRE_BYTES - 1024;
	if (!at.size || (!redrawn && fits())) return grimoire;
	return changed(grimoire, (text) => at.get(text) ?? text) as SharedGrimoire;
}

/**
 * `grimoire` with the pictures back, from the room's script; with none of them for a player who
 * hasn't trusted that script's file, and never one that other devices don't show.
 */
export function withPictures(
	grimoire: SharedGrimoire,
	script: Script | undefined,
	trusted: boolean
): SharedGrimoire {
	const pictures = trusted && script ? scriptPictures(script) : [];
	const shown = new Map<string, string | undefined>();
	const at = (place: string, i: number) => {
		if (!shown.has(place))
			shown.set(place, pictures[i] && isSafeDataPicture(pictures[i]) ? pictures[i] : undefined);
		return shown.get(place);
	};
	return changed(grimoire, (text) => {
		const place = PLACE.exec(text);
		return place ? at(text, Number(place[1])) : text;
	}) as SharedGrimoire;
}
