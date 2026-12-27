import { describe, expect, it } from 'vitest';
import { toScript } from '#lib/core/data/index.ts';
import { characterLookup, type Game, type Seat } from '#lib/core/model/index.ts';
import { createGame, dispatch } from '#lib/core/engine/index.ts';
import { testGameCast, testGameData, testGameScript } from '#lib/core/testing/game-data.ts';
import {
	causeFlagText,
	causeLabel,
	isOrphan,
	seatIssues,
	placingAlignment,
	recommendedTravellers,
	reminderFitWarning,
	seatMisses,
	pickerGroups,
	tableCheck
} from './board.ts';
import { addTestGames, BAR_THE_DOORS } from '#lib/core/testing/games/index.ts';

addTestGames();

const data = testGameData();
const tb = toScript({
	...testGameScript('first-round'),
	characters: testGameCast('first-round')
});
const characters = characterLookup(data, tb);

function seat(characterId?: string): Seat {
	return {
		seatId: 's',
		characterId,
		dead: false,
		ghostVoteUsed: false,
		overrides: [],
		reminders: []
	};
}

describe('pickerGroups', () => {
	it('offers the script by type, plus every Traveller', () => {
		const groups = pickerGroups(characters, tb, ['townsfolk', 'demon', 'traveller'], false);
		expect(groups.map((g) => g.type)).toEqual(['townsfolk', 'demon', 'traveller']);
		expect(groups[0].characters.map((c) => c.id)).toEqual(
			tb.entries.flatMap((e) =>
				e.kind === 'official' && characters.get(e.id)?.type === 'townsfolk' ? [e.id] : []
			)
		);
		expect(groups[1].characters.map((c) => c.id)).toEqual(['outlaw']);
		expect(groups[2].characters.some((c) => c.id === 'quickdraw')).toBe(true);
		expect(groups[2].characters.some((c) => c.id === 'coffeewagon')).toBe(true);
	});
	it('adds characters off the script when asked, after the script ones', () => {
		const demons = pickerGroups(characters, tb, ['demon'], true)[0].characters;
		expect(demons[0].id).toBe('outlaw');
		expect(demons.some((c) => c.id === 'revenant')).toBe(true);
	});
});

describe('isOrphan', () => {
	it('flags a character that is not on the script, never a Traveller', () => {
		expect(isOrphan(seat('outlaw'), tb, characters)).toBe(false);
		expect(isOrphan(seat('revenant'), tb, characters)).toBe(true);
		expect(isOrphan(seat('quickdraw'), tb, characters)).toBe(false);
		expect(isOrphan(seat(), tb, characters)).toBe(false);
	});

	it('flags a Traveller in a game with no type that joins beyond the table (Werewolf)', () => {
		const werewolf = {
			...tb,
			meta: { ...tb.meta, id: '_meta' as const, name: 'TB', ruleset: BAR_THE_DOORS.id }
		};
		expect(isOrphan(seat('coffeewagon'), werewolf, characters)).toBe(true);
		expect(recommendedTravellers(werewolf, characters)).toEqual([]);
	});

	// Trevor, 2026-10-23: a character a special rule put in play (+1) is not flagged.
	it('does not flag a character a special rule put in play', () => {
		const allowed = new Set(['revenant']);
		expect(isOrphan(seat('revenant'), tb, characters, allowed)).toBe(false);
		expect(isOrphan(seat('rattlesnake'), tb, characters, allowed)).toBe(true);
	});
});

describe('seatIssues', () => {
	// Trevor, 2026-11-15: the top-middle mark is a generic issue mark that says what is wrong.
	it('lists a character not on the script, and nothing for a seat that is fine', () => {
		expect(seatIssues(seat('revenant'), tb, characters)).toEqual([
			{ kind: 'off-script', characterId: 'revenant' }
		]);
		expect(seatIssues(seat('outlaw'), tb, characters)).toEqual([]);
		expect(seatIssues(seat(), tb, characters)).toEqual([]);
		expect(seatIssues(seat('revenant'), tb, characters, new Set(['revenant']))).toEqual([]);
	});
});

describe('causeLabel', () => {
	// Travellers and /Exile: Travellers are exiled, not executed.
	it('says Exiled for a Traveller', () => {
		expect(causeLabel('execution', characters)).toBe('Executed');
		expect(causeLabel('execution', characters, true)).toBe('Exiled');
		expect(causeLabel('exile', characters)).toBe('Exiled');
	});
});

describe('causeFlagText', () => {
	// Trevor (2026-11-02): "Unless Player registers as Demon" and "Only if Player registers as Demon".
	const game = { seats: {}, seating: [] } as unknown as Game;
	const flag = (as: 'demon' | 'not-demon') => ({
		code: 'registers' as const,
		source: { characterId: 'loner', seatId: 's' },
		as
	});

	it('the Gunfighter on a Loner: only if they register as Demon', () => {
		expect(causeFlagText(flag('demon'), game, characters, 'Ana')).toEqual({
			text: 'Only if Ana registers as Beast',
			by: 'loner'
		});
	});

	it('the Battering Ram on a Loner: unless they register as Demon', () => {
		expect(causeFlagText({ ...flag('not-demon'), unless: true }, game, characters, 'Ana')).toEqual({
			text: 'Unless Ana registers as Beast',
			by: 'loner'
		});
	});
});

describe('recommendedTravellers', () => {
	// First Round lists the Fall Guy, Quick Draw, Panhandler, Election Official and Vote Snatcher.
	it("recommends a script's own Strangers", () => {
		expect(new Set(recommendedTravellers(tb, characters))).toEqual(
			new Set(['fallguy', 'quickdraw', 'panhandler', 'electionofficial', 'votesnatcher'])
		);
	});
});

describe('placingAlignment', () => {
	it("is the alignment of the seat holding the reminder's character", () => {
		const evilEmpath: Seat = { ...seat('pianoplayer'), seatId: 'a', alignment: 'evil' };
		const game = { seating: ['a'], seats: { a: evilEmpath } } as unknown as Game;
		expect(placingAlignment(game, 'pianoplayer', characters)).toBe('evil');
		expect(placingAlignment(game, 'apothecary', characters)).toBeUndefined();
	});
});

describe('tableCheck', () => {
	// Setup : 5 players are 3 Townsfolk, 0 Outsiders,
	// 1 Minion, 1 Demon; 6 players add an Outsider. The Railroad Tycoon adds two Outsiders.
	function table(ids: (string | undefined)[]): Game {
		const seats = ids.map((characterId, i) => ({ ...seat(characterId), seatId: `s${i}` }));
		return {
			seating: seats.map((s) => s.seatId),
			seats: Object.fromEntries(seats.map((s) => [s.seatId, s]))
		} as unknown as Game;
	}
	const five = ['barkeep', 'cardcounter', 'pianoplayer', 'apothecary', 'outlaw'];

	it('says the player count and that a full, matching table stays valid', () => {
		const g = table([...five, 'hiredhand']);
		const check = tableCheck(g, characters, { kind: 'remove-seat', seatId: 's5' });
		expect(check.players).toEqual({ before: 6, after: 5 });
		expect(check.problems).toEqual([]);
		expect(check.wasOff).toBe(false);
	});
	it('names what no longer matches', () => {
		const check = tableCheck(table(five), characters, { kind: 'remove-seat', seatId: 's3' });
		expect(check.players).toEqual({ before: 5, after: 4 });
		expect(check.problems.length).toBeGreaterThan(0);
		expect(check.wasOff).toBe(false);
	});
	it('does not count Travellers as players', () => {
		const check = tableCheck(table([...five, 'votesnatcher']), characters, {
			kind: 'remove-seat',
			seatId: 's5'
		});
		expect(check.players).toEqual({ before: 5, after: 5 });
		expect(check.problems).toEqual([]);
	});
	it('keeps the count when only the character goes', () => {
		const check = tableCheck(table(five), characters, { kind: 'remove-character', seatId: 's0' });
		expect(check.players).toEqual({ before: 5, after: 5 });
		expect(check.problems.length).toBeGreaterThan(0);
	});
});

describe('reminderFitWarning', () => {
	// Barkeep : the "Townsfolk" token marks a
	// Townsfolk; on the Apothecary it is placed anyway, with a warning.
	it('warns when a reminder goes on a seat it does not fit, and is quiet when it fits', () => {
		let n = 0;
		const ctx = { characters, newId: () => `id${++n}`, now: () => 0, random: () => 0 };
		let session = createGame({ type: 'CreateGame', script: tb, playerCount: 5 }, ctx);
		if (!session.ok) throw new Error();
		const [a, b] = session.session.game.seating;
		for (const [seatId, characterId] of [
			[a, 'apothecary'],
			[b, 'cardcounter']
		] as const) {
			session = dispatch(session.session, { type: 'AssignCharacter', seatId, characterId }, ctx);
			if (!session.ok) throw new Error();
		}
		const g = session.session.game;
		const townsfolk = { characterId: 'barkeep', label: 'Citizen' };
		expect(reminderFitWarning(g, townsfolk, a, characters)).toMatch(/character type/);
		expect(reminderFitWarning(g, townsfolk, b, characters)).toBeUndefined();
	});
});

describe('seatMisses', () => {
	it('does not judge a seat with no character on its character type', () => {
		let n = 0;
		const ctx = { characters, newId: () => `id${++n}`, now: () => 0, random: () => 0 };
		const created = createGame({ type: 'CreateGame', script: tb, playerCount: 5 }, ctx);
		if (!created.ok) throw new Error();
		const g = created.session.game;
		const townsfolk = { characterId: 'barkeep', label: 'Citizen' };
		expect(seatMisses(g, townsfolk, g.seating[0], characters)).toEqual([]);
	});
});
