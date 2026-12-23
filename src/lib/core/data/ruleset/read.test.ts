/**
 * A game file is read part by part (Trevor, 2026-12-17: "design it modularly to enable removing
 * or adding parts as necessary"): each part checks itself against its own spec, a required part
 * left out is a problem, an optional one plays as the engine's default, and the parts must agree
 * on the names one gives and another uses.
 */
import { describe, expect, it } from 'vitest';
import botc from './botc.json' with { type: 'json' };
import mafia from './mafia.json' with { type: 'json' };
import werewolf from './werewolf.json' with { type: 'json' };
import { GAME_PARTS } from './parts/index.ts';
import { partsAsPlayed, readGame } from './read.ts';

/** The file with these parts left out. */
const without = (file: Record<string, unknown>, ...keys: string[]) =>
	Object.fromEntries(Object.entries(file).filter(([key]) => !keys.includes(key)));

const problems = (raw: unknown) => {
	const read = readGame(raw);
	return read.ok ? [] : read.issues;
};

describe('reading a game file', () => {
	it('reads the bundled games with no problems', () => {
		expect(problems(botc)).toEqual([]);
		expect(problems(werewolf)).toEqual([]);
		expect(problems(mafia)).toEqual([]);
	});

	it('lists every problem with where it is', () => {
		expect(
			problems({
				...without(werewolf, 'terms'),
				day: { kind: 'majority', votes: 'shouted' },
				extra: 1
			})
		).toEqual(['extra: unknown part', 'terms: missing', 'day.votes: unknown value "shouted"']);
	});

	it('reads the oldest version whose files still fit, one of its versions so far', () => {
		const read = readGame({ ...werewolf, version: 3, fitsFrom: 2 });
		expect(read.ok && read.ruleset.fitsFrom).toBe(2);
		expect(problems({ ...werewolf, version: 3, fitsFrom: 4 })).toEqual([
			'fitsFrom: can’t be above the game’s version'
		]);
		expect(problems({ ...werewolf, fitsFrom: 'all' })).toEqual([
			'fitsFrom: expected a whole number from 1'
		]);
	});

	it('reads how the app paces the night, parts of a second too, or its usual pauses', () => {
		const narrator = { comma: 0.8, colon: 0.5, sentence: 1.25, line: 2, act: 30 };
		const pauses = [{ line: 'Night falls. Everyone, close your eyes.', phrase: 1, seconds: 2 }];
		const read = readGame({ ...werewolf, narrator: { ...narrator, pauses } });
		expect(read.ok && read.ruleset.narrator).toEqual({ ...narrator, pauses });
		const usual = readGame(werewolf);
		expect(usual.ok && usual.ruleset.narrator).toEqual(GAME_PARTS.narrator.fallback);
		expect(problems({ ...werewolf, narrator: { ...narrator, comma: 9, act: 'long' } })).toEqual([
			'narrator.comma: expected 0 to 5 seconds, got 9',
			'narrator.act: expected number, got string'
		]);
	});

	it('plays an optional part the file leaves out as the engine default, which does nothing', () => {
		const read = readGame(without(werewolf, 'setup', 'day', 'death', 'night'));
		if (!read.ok) throw new Error(read.issues.join('\n'));
		expect(read.ruleset.setup).toEqual({ kind: 'free', min: 1, max: 20 });
		expect(read.ruleset.day).toEqual(GAME_PARTS.day.fallback);
		expect(read.ruleset.day).toEqual({ kind: 'none' });
		expect(read.ruleset.death).toEqual({ reveal: 'none', speak: true, vote: 'none' });
		expect(read.ruleset.night).toEqual({ kind: 'host' });
	});

	it('reads named phases, and only the shapes the engine plays: one night-run and one day-run phase, either first', () => {
		const phases = (...runs: string[]) => ({
			phases: runs.map((r) => ({ runs: r, name: `${r} {number}` })),
			nightOrder: { first: 'First', other: 'Other' }
		});
		expect(problems({ ...werewolf, rounds: phases('night', 'day') })).toEqual([]);
		expect(problems({ ...werewolf, rounds: phases('day', 'night') })).toEqual([]);
		expect(problems({ ...werewolf, rounds: phases('day') })).toEqual([]);
		const wrong = 'rounds.phases: must be one phase run as a day, with one run as a night or none';
		expect(problems({ ...werewolf, rounds: phases('night') })).toEqual([wrong]);
		expect(problems({ ...werewolf, rounds: phases('night', 'night') })).toEqual([wrong]);
	});

	it("reads a game's summary when it has one, and only as text", () => {
		// Trevor, 2026-12-18: New game shows the chosen game's description, "summary of game".
		const read = readGame(werewolf);
		if (!read.ok) throw new Error(read.issues.join('\n'));
		expect(read.ruleset.about).toBe(werewolf.about);
		const none = readGame(without(werewolf, 'about'));
		if (!none.ok) throw new Error(none.issues.join('\n'));
		expect('about' in none.ruleset).toBe(false);
		expect(problems({ ...werewolf, about: 3 })).toEqual(['about: expected text']);
	});

	it('reads how people talk online from the game, playing as Blood on the Clocktower when it says nothing', () => {
		// Trevor, 2026-12-17: "available methods of communication are decided by the game file".
		const plain = readGame(werewolf);
		if (!plain.ok) throw new Error(plain.issues.join('\n'));
		expect(plain.ruleset.communication).toEqual({
			day: { voice: 'open', video: 'open', chat: 'open', private: 'neighbours' },
			night: { voice: 'call', video: 'call', chat: 'call', private: 'none' },
			talksDay: 'shown',
			talksNight: 'off',
			chatOnMove: 'forget',
			spectatorChat: true,
			spectatorVoice: false,
			spectatorVideo: false,
			storyteller: { inPerson: 'one-way', online: 'two-way' }
		});
		const quiet = {
			day: { voice: 'open', video: 'off', chat: 'open', private: 'anyone' },
			night: { voice: 'off', video: 'off', chat: 'off', private: 'none' },
			chatOnMove: 'keep',
			spectatorChat: false,
			spectatorVoice: true,
			spectatorVideo: false,
			storyteller: { inPerson: 'two-way', online: 'two-way' }
		};
		const read = readGame({ ...werewolf, communication: quiet });
		if (!read.ok) throw new Error(read.issues.join('\n'));
		expect(read.ruleset.communication).toEqual(quiet);
		const odd = { ...quiet, night: { ...quiet.night, voice: 'whisper' } };
		expect(problems({ ...werewolf, communication: odd })).toEqual([
			'communication.night.voice: unknown value "whisper"'
		]);
	});

	it('requires the game’s words, character types and alignments', () => {
		const required = Object.entries(GAME_PARTS)
			.filter(([, part]) => part.fallback === undefined)
			.map(([key]) => key);
		expect(required).toEqual(['terms', 'types', 'alignments']);
	});

	it('checks that the parts agree with each other', () => {
		const types = [
			...werewolf.types,
			{ id: 'minion', one: 'Wolf cub', many: 'Wolf cubs', alignment: 'pack' }
		];
		const setup = {
			...werewolf.setup,
			counts: { ...werewolf.setup.counts, '6': { villager: 4, werewolf: 1 } }
		};
		expect(problems({ ...werewolf, types, setup })).toEqual([
			'types[2].alignment: no alignment “pack”',
			'setup.counts.6: deals 5 characters to 6 players'
		]);
	});

	it('needs a version, a whole number from 1, that modes name', () => {
		expect(problems(without(werewolf, 'version'))).toEqual(['version: missing']);
		expect(problems({ ...werewolf, version: 1.5 })).toEqual([
			'version: expected a whole number from 1'
		]);
	});

	// Trevor, 2026-12-17: "allow games to be categorized, word games, execution games, etc.",
	// picking any number of categories in each author's own words.
	it('reads its categories, any number in the author’s words, and none when left out', () => {
		const read = readGame({ ...werewolf, categories: [' Execution games ', 'Hidden roles'] });
		expect(read.ok && read.ruleset.categories).toEqual(['Execution games', 'Hidden roles']);
		const none = readGame(without(werewolf, 'categories'));
		expect(none.ok && none.ruleset.categories).toEqual([]);
		expect(problems({ ...werewolf, categories: ['Word games', '', 'word games'] })).toEqual([
			'categories[1]: expected text',
			'categories[2]: listed twice'
		]);
		expect(problems({ ...werewolf, categories: 'Word games' })).toEqual([
			'categories: expected a list of text, got string'
		]);
	});

	it('refuses a game id that is not lower-case letters, digits and dashes', () => {
		expect(problems({ ...werewolf, id: 'My Game' })).toEqual([
			'id: must be lower-case letters, digits and dashes'
		]);
	});
});

describe('game parts', () => {
	// A part is one file in parts/ and one line in GAME_PARTS: a file left off the list would be
	// a part no game can set.
	it('lists every part file', () => {
		const files = Object.keys(import.meta.glob('./parts/*.ts'))
			.map((path) => path.replace('./parts/', '').replace('.ts', ''))
			.filter((name) => name !== 'part' && name !== 'index' && !name.endsWith('.test'));
		const listed = Object.keys(GAME_PARTS);
		expect(files.toSorted()).toEqual(listed.toSorted());
	});
});

describe('partsAsPlayed', () => {
	it('takes each part from the file, else its game, else the fallback', () => {
		const parts = partsAsPlayed({ day: { kind: 'block', votes: 'sequence' } }, werewolf);
		expect(parts.day).toEqual({ kind: 'block', votes: 'sequence' });
		expect(parts.death).toEqual(werewolf.death);
		expect(parts.rounds).toEqual(GAME_PARTS.rounds.fallback);
	});

	it('plays the game’s part while the file’s own does not read yet', () => {
		const parts = partsAsPlayed({ day: { kind: 'majority', votes: 'shouting' } }, werewolf);
		expect(parts.day).toEqual(werewolf.day);
	});

	it('leaves out a required part nothing gives', () => {
		const parts = partsAsPlayed({}, undefined);
		expect(parts.terms).toBeUndefined();
		expect(parts.night).toEqual(GAME_PARTS.night.fallback);
	});
});
