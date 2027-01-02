import { describe, expect, it } from 'vitest';
import { anyGameWords } from '#lib/core/data/ruleset/term-words.ts';
import { MAIN_GAME } from '#lib/core/data/ruleset/main-game.ts';
import { formatMessage } from '#lib/i18n/catalog.ts';
import { en } from '#lib/i18n/messages/en.ts';

/**
 * A part every game shares says nothing only a social deduction game has (Trevor, 2027-01-02: "we
 * use the word grim and other social deduction terms within general purpose components like
 * call"). Text that may show in any game takes the word from the game: `{Host}`, `{board}`,
 * `{Town}`; a table, a card game and the Room then say "host", "table" and "Room".
 */
const ONLY_SOME_GAMES = /\b(?:grims?|storytellers?|town(?:s| square)?)\b/i;

/** Text only a game with a Storyteller, a grim or a town ever shows, or about those games. */
const KEPT: readonly RegExp[] = [
	// The day's call back to everyone, and its place.
	/^(?:room\.callTown|day\.(?:town|timerShowTimeWhere|setupForPlayers\.)|settings\.moment\.townCall$)/,
	/^nomination-vote\.withTown$/,
	// Grim view, Share grim, and a player's own Grim tab.
	/^(?:room\.(?:pane\.board$|shareGrim\.|watch\.)|player\.|characters\.tokenSizeHelp$)/,
	// Public Town, the shared screen of a grim, and its sounds.
	/^(?:room\.town\.|settings\.soundOutput\.)/,
	// One game played by several towns, on this device and in Modes.
	/^(?:modes\.(?!game\.)|co-storytellers\.|none\.towns$|shell\.(?:leave\.town|lastGameDeleteTown))/,
	// The people who run these games: their list, rulings, rating and sounds.
	/^(?:storytellers\.|none\.storytellers$|rulings\.|contribute\.rulings\.|public-games\.tag\.)/,
	/^(?:settings\.group\.games$|api-keys\.part\.settings\.sounds$)/,
	// The demo game's own features.
	/^showcase\./,
	// The stream of a grim, and words people agreed to as written (CONSENT_WORDING).
	/^(?:stream\.|voice\.record\.)/
];

/** Text with the placeholders taken out: a placeholder is the game's word, not ours. */
function words(message: unknown): string {
	const said = typeof message === 'string' ? message : Object.values(message as object).join(' ');
	return said.replace(/\{[^}]*\}/g, '');
}

const hardCoded = Object.entries(en).filter(([, message]) => ONLY_SOME_GAMES.test(words(message)));

describe('text every game shares', () => {
	it('never says Storyteller, grim or Town itself', () => {
		const found = hardCoded
			.filter(([key]) => !KEPT.some((about) => about.test(key)))
			.map(([key, message]) => `${key}: ${words(message)}`);
		expect(found).toEqual([]);
	});

	it('keeps no exception that nothing needs', () => {
		const spare = KEPT.filter((about) => !hardCoded.some(([key]) => about.test(key)));
		expect(spare).toEqual([]);
	});

	it('says host, table and Room where no game has its own words', () => {
		const say = (text: string) => formatMessage(text, {}, 'en', anyGameWords(MAIN_GAME));
		expect(say('{Host}')).toBe('Host');
		expect(say('Become the {Host}?')).toBe('Become the host?');
		expect(say('You’re in. {Host} and all.')).toBe('You’re in. Host and all.');
		expect(say('123456 · {Host}: Ann')).toBe('123456 · Host: Ann');
		expect(say('On the {board}')).toBe('On the table');
		expect(say('{Town}')).toBe('Room');
	});
});
