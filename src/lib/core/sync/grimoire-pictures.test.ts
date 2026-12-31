import { describe, expect, it } from 'vitest';
import type { Script } from '#lib/core/data/index.ts';
import { grimoireToSend, NO_PLACES, picturePlaces, withPictures } from './grimoire-pictures.ts';
import { MAX_GRIMOIRE_BYTES } from './shared-grimoire.ts';

const PNG =
	'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
const SVG = 'data:image/svg+xml;base64,PHN2Zy8+';
const LINK = 'https://images.example.test/lamp.png';

const script = (...images: string[]) =>
	({
		meta: { name: 'Dusk' },
		entries: [
			{ kind: 'official', id: 'cardcounter' },
			{ kind: 'custom', character: { id: 'lamp', name: 'Lamp', image: images } }
		]
	}) as unknown as Script;
const grimoire = (s: Script, note = '') => ({
	saved: { log: { entries: [{ events: [{ type: 'game/created', script: s }] }] }, note }
});

describe('a shared grimoire', () => {
	it('goes whole while it fits and other devices take its pictures as they are', () => {
		const game = script(PNG, LINK);
		const shared = grimoire(game);
		expect(grimoireToSend(shared, picturePlaces(game, game))).toBe(shared);
	});

	it('leaves out pictures the room has when it is too large, and gets them back', () => {
		const game = script(PNG, LINK);
		const shared = grimoire(game, 'a'.repeat(MAX_GRIMOIRE_BYTES));
		const sent = grimoireToSend(shared, picturePlaces(game, game));
		expect(JSON.stringify(sent).includes(PNG)).toBe(false);
		expect(withPictures(sent, game, true)).toEqual(shared);
	});

	it("shows the pictures the room was sent in place of the game's own", () => {
		const game = script(SVG, LINK);
		const room = script(PNG, LINK);
		const sent = grimoireToSend(grimoire(game), picturePlaces(game, room));
		expect(withPictures(sent, room, true)).toEqual(grimoire(room));
	});

	it("has none of them until its player trusts the script's file, or has the script", () => {
		const game = script(SVG, LINK);
		const sent = grimoireToSend(grimoire(game), picturePlaces(game, script(PNG, LINK)));
		expect(withPictures(sent, script(PNG, LINK), false)).toEqual(grimoire(script(LINK)));
		expect(withPictures(sent, undefined, true)).toEqual(grimoire(script(LINK)));
	});

	it('has no places when the room was sent the script without its pictures', () => {
		expect(picturePlaces(script(PNG), script())).toBe(NO_PLACES);
	});
});
