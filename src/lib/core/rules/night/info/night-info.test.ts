/**
 * Night info worked out from the grimoire and the day log. Each scenario paraphrases the
 * character's ability as its wiki page states it:
 * - Newspaper Editor
 * - Poll Watcher
 * - Coroner
 * - Tipster
 * - Rumour Monger
 * - Gravedigger
 * - Barkeep, /Bookkeeper, /Private Eye, /Card Counter,
 *   /Piano Player, /Fortune_Teller, /Old Friend, /Hotelier, /Matchmaker, /Retired Ranger
 * - Drunk, /Apothecary, /Liar King, /Peeping Tom, /Loner
 */
import { describe, expect, it } from 'vitest';
import type { Command } from '#lib/core/engine/index.ts';
import {
	castGame,
	run,
	testCharacters as characters,
	testCharacters
} from '#lib/core/model/fixtures.test-support.ts';
import { parseCharacter } from '#lib/core/data/parse.ts';
import { Issues } from '#lib/core/data/validate.ts';
import { testGameData } from '#lib/core/testing/game-data.ts';
import {
	abnormalCauses,
	infoPicker,
	infoRecord,
	isAllowed,
	isTruthful,
	truthfulFirst
} from './picker.ts';
import { abnormalSinceDawn } from './abnormal-uses.ts';
import { answerCauses, nightAnswer } from './answers.ts';
import { validInformation } from './valid-info.ts';
import { withNightInfo } from './steps.ts';
import { nightOrder } from '#lib/core/rules/night/night-order.ts';

/** The night answer for a character that has one (each test's does). */
function answerOf(...args: Parameters<typeof nightAnswer>) {
	const a = nightAnswer(...args);
	if (!a) throw new Error(`no night answer for ${args[2]}`);
	return a;
}

const names = ['Ana', 'Ben', 'Cat', 'Dev', 'Eve', 'Fay', 'Gus', 'Hal'];

const snv = [
	'newspapereditor',
	'pollwatcher',
	'tipster',
	'rumourmonger',
	'hexer',
	'plaguerider',
	'snakeoilseller',
	'oddity'
];

describe('Newspaper Editor', () => {
	it('hears yes when a Minion nominated today, and who', () => {
		const { game: g, seats } = castGame(snv, (s) => ({
			type: 'Nominate',
			nominator: s[4],
			nominee: s[0]
		}));
		expect(answerOf(g, seats[0], 'newspapereditor', characters)).toMatchObject({
			kind: 'yes-no',
			value: true,
			because: [seats[4]]
		});
	});

	it('hears no when only good players and the Demon nominated', () => {
		const { game: g, seats } = castGame(
			snv,
			(s) => ({ type: 'Nominate', nominator: s[3], nominee: s[4] }),
			(s) => ({ type: 'Nominate', nominator: s[5], nominee: s[3] })
		);
		expect(answerOf(g, seats[0], 'newspapereditor', characters)).toMatchObject({
			value: false,
			because: []
		});
	});

	it('reads the current day log only: after New day nothing is recorded again', () => {
		const { session, ctx, seats } = castGame(snv, (s) => ({
			type: 'Nominate',
			nominator: s[4],
			nominee: s[0]
		}));
		const next = run(session, ctx, { type: 'NewDay' });
		expect(answerOf(next.game, seats[0], 'newspapereditor', characters)).toMatchObject({
			kind: 'none'
		});
	});

	// Trevor (2026-10-23): "town crier is giving valid info no when we haven't implemented
	// nomination tracking". With no nominations recorded the answer is unknown, never no.
	it('gives no answer until a nomination is recorded today', () => {
		const { game: g, seats } = castGame(snv);
		expect(answerOf(g, seats[0], 'newspapereditor', characters)).toMatchObject({
			kind: 'none',
			reason: 'No nominations recorded today',
			because: []
		});
	});

	it('is unreliable while the Newspaper Editor is poisoned', () => {
		const { game: g, seats } = castGame(snv, (s) => ({
			type: 'AddReminder',
			seatId: s[0],
			reminder: { characterId: 'plaguerider', label: 'Poisoned' }
		}));
		expect(answerOf(g, seats[0], 'newspapereditor', characters).unreliable).toBe('poisoned');
	});

	it('must be false with a Liar King in play', () => {
		const cast = snv.map((id) => (id === 'plaguerider' ? 'liarking' : id));
		const { game: g, seats } = castGame(cast);
		expect(answerOf(g, seats[0], 'newspapereditor', characters).mustBeFalse).toBe(true);
	});

	// Trevor, 2026-10-17: only players whose registration could change the answer.
	it('flags a Peeping Tom or Loner who nominated, who might register as something else', () => {
		const cast = ['newspapereditor', 'peepingtom', 'loner', 'outlaw', 'cardcounter'];
		const quiet = castGame(cast);
		expect(answerOf(quiet.game, quiet.seats[0], 'newspapereditor', characters).misregister).toEqual(
			[]
		);
		const { game: g, seats } = castGame(
			cast,
			(s) => ({ type: 'Nominate', nominator: s[1], nominee: s[4] }),
			(s) => ({ type: 'Nominate', nominator: s[2], nominee: s[3] })
		);
		const a = answerOf(g, seats[0], 'newspapereditor', characters);
		expect(a.misregister).toEqual([seats[1], seats[2]]);
		// Why: the nominators as they are, and what each registration would make it.
		expect(a.why.facts.map((f) => [f.seatId, f.characterId, f.type])).toEqual([
			[seats[1], 'peepingtom', 'minion'],
			[seats[2], 'loner', 'outsider']
		]);
		expect(a.why.alternatives.find((x) => x.seatId === seats[2])!.as).toContainEqual({
			alignment: 'good',
			type: 'minion',
			value: { kind: 'yes-no', value: true }
		});
	});

	// Trevor, 2026-10-24: "town crier lacks day button to track nomination".
	it("hears the Storyteller's Minion nominated mark over the nominations recorded", () => {
		const { game: g, seats } = castGame(
			snv,
			(s) => ({ type: 'Nominate', nominator: s[0], nominee: s[1] }),
			() => ({ type: 'SetDayMark', mark: 'minion-nominated', value: true })
		);
		expect(answerOf(g, seats[0], 'newspapereditor', characters)).toMatchObject({
			kind: 'yes-no',
			value: true
		});
		const none = castGame(snv, () => ({
			type: 'SetDayMark',
			mark: 'minion-nominated',
			value: false
		}));
		expect(answerOf(none.game, none.seats[0], 'newspapereditor', characters)).toMatchObject({
			kind: 'yes-no',
			value: false
		});
	});

	it('shows what the Storyteller recorded, as their override', () => {
		const { game: g, seats } = castGame(snv, (s) => ({
			type: 'RecordNightInfo',
			seatId: s[0],
			characterId: 'newspapereditor',
			text: 'Shown no'
		}));
		expect(answerOf(g, seats[0], 'newspapereditor', characters).shown).toMatchObject({
			text: 'Shown no'
		});
	});
});

describe('Poll Watcher', () => {
	it('has no answer until the Storyteller marks whether the Demon voted', () => {
		const { game: g, seats } = castGame(snv);
		expect(answerOf(g, seats[1], 'pollwatcher', characters).kind).toBe('none');
	});

	it('hears yes when the Demon voted, and no when it did not', () => {
		const voted = castGame(snv, () => ({ type: 'SetDayMark', mark: 'demon-voted', value: true }));
		expect(answerOf(voted.game, voted.seats[1], 'pollwatcher', characters)).toMatchObject({
			kind: 'yes-no',
			value: true,
			because: [voted.seats[5]]
		});
		const not = castGame(snv, () => ({ type: 'SetDayMark', mark: 'demon-voted', value: false }));
		expect(answerOf(not.game, not.seats[1], 'pollwatcher', characters)).toMatchObject({
			value: false
		});
	});
});

describe('Coroner', () => {
	const tb = ['coroner', 'barkeep', 'gunfighter', 'newlywed', 'apothecary', 'outlaw', 'hiredhand'];

	it('learns the character of the player executed today', () => {
		const { game: g, seats } = castGame(tb, (s) => ({ type: 'Execute', seatId: s[4] }));
		expect(answerOf(g, seats[0], 'coroner', characters)).toMatchObject({
			kind: 'character',
			value: 'apothecary',
			because: [seats[4]]
		});
	});

	it('learns the Drunk, not the Townsfolk the Drunk thinks they are', () => {
		const { game: g, seats } = castGame(
			tb,
			(s) => ({
				type: 'AddReminder',
				seatId: s[1],
				reminder: { characterId: 'impostor', label: 'Is The Impostor' }
			}),
			(s) => ({ type: 'Execute', seatId: s[1] })
		);
		expect(answerOf(g, seats[0], 'coroner', characters)).toMatchObject({ value: 'impostor' });
	});

	it('learns nothing when the executed player did not die by it', () => {
		const { game: g, seats } = castGame(
			tb,
			(s) => ({ type: 'SetDead', seatId: s[2], dead: true }),
			(s) => ({ type: 'Execute', seatId: s[2] })
		);
		expect(answerOf(g, seats[0], 'coroner', characters).kind).toBe('none');
	});

	it('learns nothing once the execution is removed from the log', () => {
		const { session, ctx, seats } = castGame(tb, (s) => ({ type: 'Execute', seatId: s[4] }));
		const removed = run(session, ctx, {
			type: 'RemoveDayEntry',
			entryId: session.game.today.entries[0].entryId
		});
		expect(answerOf(removed.game, seats[0], 'coroner', characters).kind).toBe('none');
	});

	it('without a day log, reads the dead player carrying the Died Today reminder', () => {
		const { game: g, seats } = castGame(
			tb,
			(s) => ({ type: 'SetDead', seatId: s[5], dead: true, cause: 'execution' }),
			(s) => ({
				type: 'AddReminder',
				seatId: s[5],
				reminder: { characterId: 'coroner', label: 'Died Today' }
			})
		);
		expect(answerOf(g, seats[0], 'coroner', characters)).toMatchObject({
			kind: 'character',
			value: 'outlaw',
			because: [seats[5]]
		});
	});

	it('marks the answer unreliable when the Coroner is poisoned', () => {
		const { game: g, seats } = castGame(
			tb,
			(s) => ({ type: 'Execute', seatId: s[2] }),
			(s) => ({
				type: 'AddReminder',
				seatId: s[0],
				reminder: { characterId: 'apothecary', label: 'Poisoned' }
			})
		);
		expect(answerOf(g, seats[0], 'coroner', characters)).toMatchObject({
			value: 'gunfighter',
			unreliable: 'poisoned'
		});
	});

	// Abilities: a dead Apothecary's poison ends at once.
	it('is reliable again once the Apothecary who poisoned them is executed', () => {
		const { game: g, seats } = castGame(
			tb,
			(s) => ({
				type: 'AddReminder',
				seatId: s[0],
				reminder: { characterId: 'apothecary', label: 'Poisoned' }
			}),
			(s) => ({ type: 'Execute', seatId: s[4] })
		);
		const answer = answerOf(g, seats[0], 'coroner', characters);
		expect(answer).toMatchObject({ value: 'apothecary' });
		expect(answer).not.toHaveProperty('unreliable');
	});

	// Exile: exile is not an execution.
	it('learns nothing from an exiled Traveller', () => {
		const { game: g, seats } = castGame(
			[...tb, 'panhandler'],
			(s) => ({ type: 'SetAlignment', seatId: s[7], alignment: 'good' }),
			(s) => ({ type: 'Exile', seatId: s[7] })
		);
		expect(answerOf(g, seats[0], 'coroner', characters).kind).toBe('none');
	});
});

describe('Tipster', () => {
	it('counts guesses that match true characters (a guess of the Drunk’s token is wrong)', () => {
		const { game: g, seats } = castGame(
			['tipster', 'barkeep', 'hexer', 'plaguerider', 'snakeoilseller'],
			(s) => ({
				type: 'AddReminder',
				seatId: s[1],
				reminder: { characterId: 'impostor', label: 'Is The Impostor' }
			}),
			(s) => ({
				type: 'DayNote',
				characterId: 'tipster',
				seatId: s[0],
				text: 'Guessed loudly',
				guesses: [
					{ seatId: s[1], characterId: 'barkeep' },
					{ seatId: s[2], characterId: 'hexer' },
					{ seatId: s[3], characterId: 'plaguerider' },
					{ seatId: s[4], characterId: 'rumourmonger' }
				]
			})
		);
		expect(answerOf(g, seats[0], 'tipster', characters)).toMatchObject({
			kind: 'number',
			value: 2,
			because: [seats[2], seats[3]]
		});
	});

	// Wiki Tipster example 2, paraphrased: one player guessed as two characters is two guesses.
	it('counts each guess of a player guessed as several characters, the same guess twice', () => {
		const { game: g, seats } = castGame(
			['tipster', 'hexer', 'plaguerider'],
			(s) => ({
				type: 'DayNote',
				characterId: 'tipster',
				text: '',
				guesses: [
					{ seatId: s[1], characterId: 'stagemanager' },
					{ seatId: s[1], characterId: 'hexer' },
					{ seatId: s[2], characterId: 'hexer' }
				]
			}),
			(s) => ({
				type: 'DayNote',
				characterId: 'tipster',
				text: '',
				guesses: [{ seatId: s[1], characterId: 'hexer' }]
			})
		);
		const out = answerOf(g, seats[0], 'tipster', characters);
		// Trevor, 2026-11-02: guessing the same player and character twice counts twice.
		expect(out).toMatchObject({ value: 2, because: [seats[1]] });
		expect(out.why.facts).toHaveLength(4);
	});

	it('has no answer with no guesses logged', () => {
		const { game: g, seats } = castGame(['tipster', 'hexer', 'plaguerider']);
		expect(answerOf(g, seats[0], 'tipster', characters).kind).toBe('none');
	});
});

describe('Rumour Monger', () => {
	const statement =
		(holds?: boolean) =>
		(s: string[]): Command => ({
			type: 'DayNote',
			characterId: 'rumourmonger',
			seatId: s[0],
			text: 'Ben is the Demon',
			...(holds === undefined ? {} : { holds })
		});

	it('says a player dies when today’s statement was marked true', () => {
		const { game: g, seats } = castGame(['rumourmonger', 'plaguerider', 'hexer'], statement(true));
		expect(answerOf(g, seats[0], 'rumourmonger', characters)).toMatchObject({
			kind: 'yes-no',
			value: true
		});
	});

	it('says nobody dies when it was marked false', () => {
		const { game: g, seats } = castGame(['rumourmonger', 'plaguerider', 'hexer'], statement(false));
		expect(answerOf(g, seats[0], 'rumourmonger', characters)).toMatchObject({
			kind: 'yes-no',
			value: false
		});
	});

	it('asks for the truth, or for a statement, when either is missing', () => {
		const unmarked = castGame(['rumourmonger', 'plaguerider', 'hexer'], statement());
		expect(answerOf(unmarked.game, unmarked.seats[0], 'rumourmonger', characters)).toMatchObject({
			kind: 'none',
			reason: 'Mark whether the statement was true'
		});
		const silent = castGame(['rumourmonger', 'plaguerider', 'hexer']);
		expect(answerOf(silent.game, silent.seats[0], 'rumourmonger', characters).kind).toBe('none');
	});

	it('is not reliable while the Rumour Monger is poisoned (no death)', () => {
		const { game: g, seats } = castGame(
			['rumourmonger', 'plaguerider', 'hexer', 'apothecary'],
			statement(true),
			(s) => ({
				type: 'AddReminder',
				seatId: s[0],
				reminder: { characterId: 'apothecary', label: 'Poisoned' }
			})
		);
		expect(answerOf(g, seats[0], 'rumourmonger', characters)).toMatchObject({
			unreliable: 'poisoned'
		});
	});
});

describe('Gravedigger', () => {
	it('counts dead evil players, including a Revenant that registers as dead', () => {
		const { game: g, seats } = castGame(
			['gravedigger', 'hexer', 'stagemanager', 'revenant', 'snakeoilseller'],
			(s) => ({ type: 'SetDead', seatId: s[1], dead: true }),
			(s) => ({ type: 'SetDead', seatId: s[4], dead: true }),
			(s) => ({
				type: 'AddReminder',
				seatId: s[3],
				reminder: { characterId: 'revenant', label: 'Dead' }
			})
		);
		expect(answerOf(g, seats[0], 'gravedigger', characters)).toMatchObject({
			value: 2,
			because: [seats[1], seats[3]]
		});
	});
});

describe('info picker', () => {
	const tb = [
		'barkeep',
		'gunfighter',
		'newlywed',
		'hiredhand',
		'apothecary',
		'outlaw',
		'cardcounter'
	];

	it('Barkeep: pairs of a Townsfolk and any other player, never herself', () => {
		const { game: g, seats } = castGame(tb);
		const picker = infoPicker(g, seats[0], 'barkeep', characters)!;
		expect(picker).toMatchObject({ kind: 'pair-character', seatCount: 2, anyAllowed: false });
		const gunfighter = picker.options.filter((o) => o.characterId === 'gunfighter');
		expect(gunfighter).toHaveLength(5);
		expect(gunfighter.every((o) => o.seats[0] === seats[1] && !o.seats.includes(seats[0]))).toBe(
			true
		);
		expect(new Set(picker.options.map((o) => o.characterId))).toEqual(
			new Set(['gunfighter', 'newlywed', 'cardcounter'])
		);
		expect(isTruthful(picker, { seats: [seats[4], seats[1]], characterId: 'gunfighter' })).toBe(
			true
		);
		expect(isTruthful(picker, { seats: [seats[4], seats[1]], characterId: 'newlywed' })).toBe(
			false
		);
		// Truthful seats come first, in the order of the Townsfolk.
		expect(truthfulFirst(picker, g).seats.slice(0, 3)).toEqual([seats[1], seats[2], seats[6]]);
	});

	it('Barkeep: the Drunk is not a Townsfolk to learn about', () => {
		const { game: g, seats } = castGame(tb, (s) => ({
			type: 'AddReminder',
			seatId: s[1],
			reminder: { characterId: 'impostor', label: 'Is The Impostor' }
		}));
		const picker = infoPicker(g, seats[0], 'barkeep', characters)!;
		expect(picker.options.some((o) => o.seats[0] === seats[1])).toBe(false);
	});

	it('allows every option, marked, when the Barkeep is poisoned', () => {
		const { game: g, seats } = castGame(tb, (s) => ({
			type: 'AddReminder',
			seatId: s[0],
			reminder: { characterId: 'apothecary', label: 'Poisoned' }
		}));
		const picker = infoPicker(g, seats[0], 'barkeep', characters)!;
		expect(picker).toMatchObject({ anyAllowed: true, unreliable: 'poisoned' });
		const lie = { seats: [seats[4], seats[5]], characterId: 'newlywed' };
		expect(isTruthful(picker, lie)).toBe(false);
		expect(isAllowed(picker, lie)).toBe(true);
	});

	it('records the Townsfolk token on the real one and Wrong on the other', () => {
		const { game: g, seats } = castGame(tb);
		const picker = infoPicker(g, seats[0], 'barkeep', characters)!;
		const record = infoRecord(
			picker,
			{ seats: [seats[4], seats[1]], characterId: 'gunfighter' },
			{ seat: (s) => names[seats.indexOf(s)], character: (id) => id },
			g,
			characters
		);
		expect(record).toEqual({
			text: 'Shown Eve and Ben: one is the gunfighter',
			reminders: [
				{ seatId: seats[1], reminder: { characterId: 'barkeep', label: 'Citizen' } },
				{ seatId: seats[4], reminder: { characterId: 'barkeep', label: 'Wrong' } }
			]
		});
	});

	it('Bookkeeper: learns the Drunk as an Outsider, or 0 with no Outsiders', () => {
		const drunk = castGame(
			['bookkeeper', 'barkeep', 'outlaw', 'apothecary', 'cardcounter'],
			(s) => ({
				type: 'AddReminder',
				seatId: s[1],
				reminder: { characterId: 'impostor', label: 'Is The Impostor' }
			})
		);
		const picker = infoPicker(drunk.game, drunk.seats[0], 'bookkeeper', characters)!;
		expect(new Set(picker.options.map((o) => o.characterId))).toEqual(new Set(['impostor']));
		const none = castGame(['bookkeeper', 'barkeep', 'outlaw', 'apothecary', 'cardcounter']);
		const empty = infoPicker(none.game, none.seats[0], 'bookkeeper', characters)!;
		expect(empty.options).toEqual([{ seats: [], none: true, number: 0 }]);
		expect(isTruthful(empty, { seats: [], none: true })).toBe(true);
	});

	it('Private Eye: pairs with a Minion', () => {
		const { game: g, seats } = castGame([
			'privateeye',
			'gunfighter',
			'railroadtycoon',
			'outlaw',
			'cardcounter'
		]);
		const picker = infoPicker(g, seats[0], 'privateeye', characters)!;
		expect(new Set(picker.options.map((o) => o.characterId))).toEqual(new Set(['railroadtycoon']));
	});

	it('Card Counter: pairs of evil neighbours, around the circle', () => {
		// Seats 0 and 4 are neighbours round the circle; 2 and 3 sit together.
		const { game: g, seats } = castGame([
			'apothecary',
			'cardcounter',
			'railroadtycoon',
			'outlaw',
			'righthand'
		]);
		const picker = infoPicker(g, seats[1], 'cardcounter', characters)!;
		expect(picker.options).toEqual([{ seats: [], number: 3 }]);
		expect(isTruthful(picker, { seats: [], number: 3 })).toBe(true);
	});

	it('Piano Player: evil among the nearest alive neighbours', () => {
		const { game: g, seats } = castGame(
			['outlaw', 'cardcounter', 'pianoplayer', 'gunfighter', 'apothecary'],
			(s) => ({
				type: 'SetDead',
				seatId: s[3],
				dead: true
			})
		);
		const picker = infoPicker(g, seats[2], 'pianoplayer', characters)!;
		expect(picker.options).toEqual([{ seats: [], number: 1 }]);
	});

	it('Card Reader: yes for the Demon or the red herring', () => {
		const { game: g, seats } = castGame(
			['cardreader', 'cardcounter', 'outlaw', 'gunfighter', 'apothecary'],
			(s) => ({
				type: 'AddReminder',
				seatId: s[1],
				reminder: { characterId: 'cardreader', label: 'Red Herring' }
			})
		);
		const picker = infoPicker(g, seats[0], 'cardreader', characters)!;
		expect(isTruthful(picker, { seats: [seats[3], seats[2]], yes: true })).toBe(true);
		expect(isTruthful(picker, { seats: [seats[1], seats[4]], yes: true })).toBe(true);
		expect(isTruthful(picker, { seats: [seats[3], seats[4]], yes: false })).toBe(true);
		expect(isTruthful(picker, { seats: [seats[3], seats[4]], yes: true })).toBe(false);
	});

	it('Old Friend: one good player; Hotelier: three players with exactly one evil', () => {
		const { game: g, seats } = castGame([
			'oldfriend',
			'hotelier',
			'outlaw',
			'gunfighter',
			'apothecary',
			'cardcounter'
		]);
		const oldfriend = infoPicker(g, seats[0], 'oldfriend', characters)!;
		expect(oldfriend.options.map((o) => o.seats[0])).toEqual([seats[1], seats[3], seats[5]]);
		const hotelier = infoPicker(g, seats[1], 'hotelier', characters)!;
		expect(isTruthful(hotelier, { seats: [seats[2], seats[3], seats[5]] })).toBe(true);
		expect(isTruthful(hotelier, { seats: [seats[2], seats[4], seats[5]] })).toBe(false);
		const record = infoRecord(
			hotelier,
			{ seats: [seats[2], seats[3], seats[5]] },
			{ seat: (s) => s, character: (id) => id },
			g,
			characters
		);
		expect(record.reminders.map((r) => r.reminder.label)).toEqual(['Know', 'Know', 'Know']);
	});

	it('with a Liar King, only false information is allowed', () => {
		const { game: g, seats } = castGame([
			'barkeep',
			'gunfighter',
			'liarking',
			'hexer',
			'snakeoilseller'
		]);
		const picker = infoPicker(g, seats[0], 'barkeep', characters)!;
		expect(picker.mustBeFalse).toBe(true);
		const truth = { seats: [seats[1], seats[2]], characterId: 'gunfighter' };
		expect(isAllowed(picker, truth)).toBe(false);
		expect(isAllowed(picker, { ...truth, characterId: 'snakeoilseller' })).toBe(true);
	});

	it('covers only the first-night information characters', () => {
		const { game: g, seats } = castGame(['rumourmonger', 'outlaw', 'cardcounter']);
		expect(infoPicker(g, seats[0], 'rumourmonger', characters)).toBeUndefined();
	});
});

describe('withNightInfo', () => {
	it('adds answers and pickers to the matching night-order steps only', () => {
		const data = testGameData();
		const { game: g, seats } = castGame(
			['newspapereditor', 'barkeep', 'coroner', 'hexer', 'outlaw', 'cardcounter', 'deputy'],
			(s) => ({ type: 'Nominate', nominator: s[3], nominee: s[0] })
		);
		const inPlay = g.seating.map((s) => data.byId.get(g.seats[s].characterId!)!);
		const other = withNightInfo(
			nightOrder({ night: 'other', sheet: data.nightSheet, inPlay, players: 7 }).steps,
			g,
			characters
		);
		const crier = other.find((s) => s.id === 'newspapereditor')!;
		expect(crier.info).toMatchObject({
			kind: 'answer',
			answers: [{ seatId: seats[0], value: true }]
		});
		expect(other.find((s) => s.id === 'coroner')!.info).toMatchObject({
			kind: 'answer',
			answers: [{ kind: 'none' }]
		});
		expect(other.find((s) => s.id === 'deputy')!.info).toBeUndefined();
		expect(other.find((s) => s.id === 'dusk')!.info).toBeUndefined();
		const first = withNightInfo(
			nightOrder({ night: 'first', sheet: data.nightSheet, inPlay, players: 7 }).steps,
			g,
			characters
		);
		expect(first.find((s) => s.id === 'barkeep')!.info).toMatchObject({
			kind: 'picker',
			pickers: [{ seatId: seats[1], kind: 'pair-character' }]
		});
		expect(first.find((s) => s.id === 'cardcounter')!.info).toMatchObject({ kind: 'picker' });
	});
});

const add =
	(i: number, characterId: string, label: string) =>
	(s: string[]): Command => ({
		type: 'AddReminder',
		seatId: s[i],
		reminder: { characterId, label }
	});

describe('registration ranges', () => {
	// Card Counter and /Loner: the Loner might register as
	// evil, so the Card Counter may be told either number.
	it('Card Counter: the true number and every number a Loner or Peeping Tom allows', () => {
		// Apothecary, Outlaw, Loner in a row: 1 true pair, 2 if the Loner registers evil.
		const { game: g, seats } = castGame([
			'cardcounter',
			'apothecary',
			'outlaw',
			'loner',
			'gunfighter'
		]);
		const picker = infoPicker(g, seats[0], 'cardcounter', characters)!;
		expect(picker.range).toEqual({ truth: 1, possible: [1, 2] });
		expect(isTruthful(picker, { seats: [], number: 1 })).toBe(true);
		expect(isTruthful(picker, { seats: [], number: 2 })).toBe(false);
		expect(isAllowed(picker, { seats: [], number: 2 })).toBe(true);
		expect(isAllowed(picker, { seats: [], number: 0 })).toBe(false);
		// Peeping Tom: might register as good, breaking a pair.
		const spy = castGame(['cardcounter', 'peepingtom', 'outlaw', 'gunfighter', 'deputy']);
		expect(infoPicker(spy.game, spy.seats[0], 'cardcounter', characters)!.range).toEqual({
			truth: 1,
			possible: [0, 1]
		});
	});

	it('Card Counter: no range when nobody may misregister, or when the Loner is poisoned', () => {
		const { game: g, seats } = castGame(
			['cardcounter', 'apothecary', 'outlaw', 'loner', 'gunfighter'],
			add(3, 'apothecary', 'Poisoned')
		);
		expect(infoPicker(g, seats[0], 'cardcounter', characters)!.range).toEqual({
			truth: 1,
			possible: [1]
		});
	});

	// Coyote: the Faux Paw player registers as
	// evil, so the true answer counts them as evil.
	it('Card Counter: the Faux Paw player counts as evil in the true answer', () => {
		const { game: g, seats } = castGame(
			['cardcounter', 'coyote', 'gunfighter', 'outlaw', 'deputy'],
			add(2, 'coyote', 'Faux Paw')
		);
		expect(infoPicker(g, seats[0], 'cardcounter', characters)!.range).toEqual({
			truth: 1,
			possible: [1]
		});
	});

	// Piano Player
	it('Piano Player: a Loner neighbour may count as evil', () => {
		const { game: g, seats } = castGame(['loner', 'pianoplayer', 'gunfighter', 'outlaw', 'deputy']);
		expect(infoPicker(g, seats[1], 'pianoplayer', characters)!.range).toEqual({
			truth: 0,
			possible: [0, 1]
		});
	});

	// Surveyor
	it('Surveyor: steps from the Demon to the nearest Minion, and what a Loner allows', () => {
		const { game: g, seats } = castGame([
			'surveyor',
			'outlaw',
			'loner',
			'gunfighter',
			'apothecary'
		]);
		// Outlaw at 1, Apothecary at 4: 2 steps round the circle; the Loner at 2 as a Minion: 1;
		// the Loner as the Demon: 2 steps to the Apothecary.
		expect(infoPicker(g, seats[0], 'surveyor', characters)!.range).toEqual({
			truth: 2,
			possible: [1, 2]
		});
	});

	// Private Eye and /Loner
	it('Private Eye: the Loner may be shown as any Minion on the script', () => {
		const { game: g, seats } = castGame([
			'privateeye',
			'loner',
			'outlaw',
			'apothecary',
			'cardcounter'
		]);
		const picker = infoPicker(g, seats[0], 'privateeye', characters)!;
		const choice = { seats: [seats[1], seats[4]], characterId: 'railroadtycoon' };
		expect(isTruthful(picker, choice)).toBe(false);
		expect(isAllowed(picker, choice)).toBe(true);
		expect(abnormalCauses(picker, choice)).toEqual([
			{ reason: 'registration', characterId: 'loner', seatId: seats[1] }
		]);
		// Not a character type the Loner can register as.
		expect(isAllowed(picker, { ...choice, characterId: 'cardcounter' })).toBe(false);
	});

	// Barkeep and /Peeping Tom
	it('Barkeep: the Peeping Tom may be shown as a Townsfolk', () => {
		const { game: g, seats } = castGame([
			'barkeep',
			'peepingtom',
			'outlaw',
			'cardcounter',
			'deputy'
		]);
		const picker = infoPicker(g, seats[0], 'barkeep', characters)!;
		expect(isAllowed(picker, { seats: [seats[1], seats[2]], characterId: 'gunfighter' })).toBe(
			true
		);
		expect(isTruthful(picker, { seats: [seats[3], seats[2]], characterId: 'cardcounter' })).toBe(
			true
		);
	});

	// Matchmaker: yes when the 2 chosen players share
	// an alignment; a Peeping Tom may register as good.
	it('Matchmaker: yes for 2 players of the same alignment', () => {
		const { game: g, seats } = castGame([
			'matchmaker',
			'cardcounter',
			'deputy',
			'outlaw',
			'peepingtom'
		]);
		const picker = infoPicker(g, seats[0], 'matchmaker', characters)!;
		expect(picker.kind).toBe('yes-no');
		expect(isTruthful(picker, { seats: [seats[1], seats[2]], yes: true })).toBe(true);
		expect(isTruthful(picker, { seats: [seats[3], seats[4]], yes: true })).toBe(true);
		expect(isTruthful(picker, { seats: [seats[1], seats[3]], yes: false })).toBe(true);
		expect(isTruthful(picker, { seats: [seats[1], seats[3]], yes: true })).toBe(false);
		// Card Counter and Peeping Tom: different, unless the Peeping Tom registers as good.
		expect(isTruthful(picker, { seats: [seats[1], seats[4]], yes: true })).toBe(false);
		expect(isAllowed(picker, { seats: [seats[1], seats[4]], yes: true })).toBe(true);
		// The Matchmaker chooses 2 other players.
		expect(picker.options.some((o) => o.seats.includes(seats[0]))).toBe(false);
	});

	// Retired Ranger: 2 players, one of them the Demon; a Loner
	// may register as the Demon.
	it('Retired Ranger: 2 players, one of them the Demon', () => {
		const { game: g, seats } = castGame(
			['retiredranger', 'cardcounter', 'outlaw', 'loner', 'apothecary'],
			(s) => ({
				type: 'SetDead',
				seatId: s[0],
				dead: true
			})
		);
		const picker = infoPicker(g, seats[0], 'retiredranger', characters)!;
		expect(picker.kind).toBe('players');
		expect(picker.seatCount).toBe(2);
		expect(isTruthful(picker, { seats: [seats[2], seats[1]] })).toBe(true);
		expect(isTruthful(picker, { seats: [seats[1], seats[4]] })).toBe(false);
		expect(isTruthful(picker, { seats: [seats[3], seats[1]] })).toBe(false);
		expect(isAllowed(picker, { seats: [seats[3], seats[1]] })).toBe(true);
		expect(picker.why.facts.map((f) => f.seatId)).toEqual([seats[2]]);
	});

	// Hotelier and /Old Friend
	it('Hotelier and Old Friend: a Peeping Tom may register as good', () => {
		const { game: g, seats } = castGame([
			'hotelier',
			'peepingtom',
			'outlaw',
			'cardcounter',
			'deputy',
			'oldfriend'
		]);
		const hotelier = infoPicker(g, seats[0], 'hotelier', characters)!;
		// Peeping Tom, Outlaw and Card Counter: two evil, unless the Peeping Tom registers as good.
		const trio = { seats: [seats[1], seats[2], seats[3]] };
		expect(isTruthful(hotelier, trio)).toBe(false);
		expect(isAllowed(hotelier, trio)).toBe(true);
		const oldfriend = infoPicker(g, seats[5], 'oldfriend', characters)!;
		expect(isAllowed(oldfriend, { seats: [seats[1]] })).toBe(true);
		expect(isAllowed(oldfriend, { seats: [seats[2]] })).toBe(false);
	});

	// Card Reader and /Loner
	it('Card Reader: a Loner may register as the Demon', () => {
		const { game: g, seats } = castGame(['cardreader', 'loner', 'outlaw', 'cardcounter', 'deputy']);
		const picker = infoPicker(g, seats[0], 'cardreader', characters)!;
		expect(isTruthful(picker, { seats: [seats[1], seats[3]], yes: false })).toBe(true);
		expect(isAllowed(picker, { seats: [seats[1], seats[3]], yes: true })).toBe(true);
		expect(isAllowed(picker, { seats: [seats[3], seats[4]], yes: true })).toBe(false);
	});

	// Gravedigger and /Town_Crier
	it('Gravedigger and Newspaper Editor answers list what registration allows', () => {
		const gravedigger = castGame(
			['gravedigger', 'loner', 'outlaw', 'cardcounter', 'hexer'],
			(s) => ({
				type: 'SetDead',
				seatId: s[1],
				dead: true
			})
		);
		expect(
			answerOf(gravedigger.game, gravedigger.seats[0], 'gravedigger', characters)
		).toMatchObject({
			value: 0,
			possible: [
				{ kind: 'number', value: 0 },
				{ kind: 'number', value: 1 }
			]
		});
		const crier = castGame(['newspapereditor', 'loner', 'outlaw', 'cardcounter', 'hexer'], (s) => ({
			type: 'Nominate',
			nominator: s[1],
			nominee: s[3]
		}));
		expect(answerOf(crier.game, crier.seats[0], 'newspapereditor', characters)).toMatchObject({
			value: false,
			possible: [
				{ kind: 'yes-no', value: false },
				{ kind: 'yes-no', value: true }
			]
		});
	});
});

// Trevor, 2026-10-17: offer a misregistration only when it could change the information,
// and show the logic behind each suggestion.
describe('relevant misregistration and why', () => {
	// Piano Player: only the alive neighbours count.
	it('Piano Player: a Loner who is not a neighbour is not offered', () => {
		const far = castGame(['pianoplayer', 'gunfighter', 'loner', 'outlaw', 'deputy']);
		const p = infoPicker(far.game, far.seats[0], 'pianoplayer', characters)!;
		expect(p.misregister).toEqual([]);
		expect(p.why.alternatives).toEqual([]);
		expect(p.why.facts.map((f) => [f.seatId, f.characterId, f.alignment])).toEqual([
			[far.seats[4], 'deputy', 'good'],
			[far.seats[1], 'gunfighter', 'good']
		]);
		const near = castGame(['pianoplayer', 'loner', 'gunfighter', 'outlaw', 'deputy']);
		const q = infoPicker(near.game, near.seats[0], 'pianoplayer', characters)!;
		expect(q.misregister).toEqual([near.seats[1]]);
		// The Piano Player counts evil players, so only the Loner's alignment is offered: good as
		// they are, or evil (Trevor, 2026-10-26), not each character type too.
		expect(q.why.alternatives).toEqual([
			{
				seatId: near.seats[1],
				source: 'loner',
				as: [{ alignment: 'evil', value: { kind: 'number', value: 1 } }]
			}
		]);
	});

	// Surveyor: steps from the Demon to its nearest
	// Minion, so a Loner matters only by character type, never by alignment.
	it('Surveyor: a Loner is offered by character type only', () => {
		const { game: g, seats } = castGame([
			'surveyor',
			'outlaw',
			'loner',
			'gunfighter',
			'apothecary'
		]);
		const p = infoPicker(g, seats[0], 'surveyor', characters)!;
		const [alt] = p.why.alternatives;
		expect(alt.seatId).toBe(seats[2]);
		expect(alt.as.length).toBeGreaterThan(0);
		for (const way of alt.as) {
			expect(way.alignment).toBeUndefined();
			expect(way.type).toBeDefined();
		}
	});

	// Piano Player: a dead player in between is skipped, so
	// a dead Loner is not a neighbour.
	it('Piano Player: a dead Loner between neighbours is not offered', () => {
		const { game: g, seats } = castGame(
			['pianoplayer', 'loner', 'gunfighter', 'outlaw', 'deputy'],
			(s) => ({
				type: 'SetDead',
				seatId: s[1],
				dead: true
			})
		);
		expect(infoPicker(g, seats[0], 'pianoplayer', characters)!.misregister).toEqual([]);
	});

	// Card Counter: only pairs of neighbours count, so a
	// Loner with no evil neighbour changes nothing.
	it('Card Counter: a Loner matters only beside an evil player', () => {
		const lone = castGame(['cardcounter', 'loner', 'gunfighter', 'outlaw', 'apothecary']);
		expect(infoPicker(lone.game, lone.seats[0], 'cardcounter', characters)!.misregister).toEqual(
			[]
		);
		const beside = castGame(['cardcounter', 'gunfighter', 'loner', 'outlaw', 'apothecary']);
		const p = infoPicker(beside.game, beside.seats[0], 'cardcounter', characters)!;
		expect(p.misregister).toEqual([beside.seats[2]]);
		expect(p.why.facts.map((f) => f.seatId)).toEqual([beside.seats[3], beside.seats[4]]);
	});

	// Coroner: only the executed player matters.
	it('Coroner: only the executed player is relevant', () => {
		const { game: g, seats } = castGame(
			['coroner', 'peepingtom', 'loner', 'outlaw', 'cardcounter'],
			(s) => ({
				type: 'Execute',
				seatId: s[2]
			})
		);
		const a = answerOf(g, seats[0], 'coroner', characters);
		expect(a.misregister).toEqual([seats[2]]);
		expect(a.why.facts.map((f) => [f.seatId, f.characterId, f.dead])).toEqual([
			[seats[2], 'loner', true]
		]);
	});

	// Gravedigger: only dead players count.
	it('Gravedigger: only dead players who may misregister are relevant', () => {
		const { game: g, seats } = castGame(
			['gravedigger', 'peepingtom', 'loner', 'outlaw', 'cardcounter'],
			(s) => ({
				type: 'SetDead',
				seatId: s[2],
				dead: true
			})
		);
		const a = answerOf(g, seats[0], 'gravedigger', characters);
		expect(a.misregister).toEqual([seats[2]]);
		expect(a.why.facts.map((f) => f.seatId)).toEqual([seats[2]]);
		expect(a.why.alternatives[0].as.map((x) => x.value)).toContainEqual({
			kind: 'number',
			value: 1
		});
	});

	// Card Reader: the Demon and the red herring.
	it('Card Reader: the logic names the Demon and the red herring', () => {
		const { game: g, seats } = castGame(
			['cardreader', 'outlaw', 'gunfighter', 'deputy', 'apothecary'],
			add(3, 'cardreader', 'Red Herring')
		);
		const p = infoPicker(g, seats[0], 'cardreader', characters)!;
		expect(p.why.facts.map((f) => [f.seatId, f.type, f.redHerring ?? false])).toEqual([
			[seats[1], 'demon', false],
			[seats[3], 'townsfolk', true]
		]);
	});

	// Auditor: registration isn't its input.
	it('Auditor: nobody is offered as misregistering', () => {
		const { game: g, seats } = castGame([
			'auditor',
			'peepingtom',
			'loner',
			'outlaw',
			'cardcounter'
		]);
		expect(answerOf(g, seats[0], 'auditor', characters).misregister).toEqual([]);
	});
});

// Auditor: the number of players whose
// ability worked abnormally; the Storyteller marks each with an Abnormal reminder.
describe('Auditor Abnormal reminders', () => {
	it('counts the players carrying Abnormal once any are placed', () => {
		const { game: g, seats } = castGame(
			['auditor', 'cardcounter', 'pianoplayer', 'outlaw', 'deputy'],
			add(1, 'auditor', 'Abnormal'),
			add(2, 'auditor', 'Abnormal')
		);
		const a = answerOf(g, seats[0], 'auditor', characters);
		expect(a).toMatchObject({ kind: 'number', value: 2, because: [seats[1], seats[2]] });
		expect(a.why.facts.map((f) => [f.seatId, f.characterId])).toEqual([
			[seats[1], 'cardcounter'],
			[seats[2], 'pianoplayer']
		]);
	});

	it('counts recorded abnormal info while no Abnormal reminder is placed', () => {
		const { game: g, seats } = castGame(['auditor', 'cardcounter', 'outlaw']);
		expect(answerOf(g, seats[0], 'auditor', characters)).toMatchObject({
			value: 0,
			because: []
		});
	});
});

describe('impaired info', () => {
	// Coroner and /Glossary: a poisoned Coroner
	// may be shown anything, but the true answer is still worked out.
	it('Coroner: the true answer, and any answer allowed, naming the poisoner', () => {
		const { game: g, seats } = castGame(
			['coroner', 'cardcounter', 'apothecary', 'outlaw'],
			add(0, 'apothecary', 'Poisoned'),
			(s) => ({ type: 'Execute', seatId: s[1] })
		);
		expect(answerOf(g, seats[0], 'coroner', characters)).toMatchObject({
			kind: 'character',
			value: 'cardcounter',
			unreliable: 'poisoned',
			impairments: [{ reason: 'poisoned', source: { characterId: 'apothecary', seatId: seats[2] } }]
		});
	});

	// Temperance Speaker: the chosen Minion has no ability.
	it('a Minion the Temperance Speaker chose: impaired info, and the step says so', () => {
		const data = testGameData();
		const { game: g, seats } = castGame(
			['temperancespeaker', 'blacklace', 'outlaw', 'cardcounter', 'deputy'],
			add(1, 'temperancespeaker', 'No Ability')
		);
		const inPlay = g.seating.map((s) => data.byId.get(g.seats[s].characterId!)!);
		const steps = withNightInfo(
			nightOrder({ night: 'first', sheet: data.nightSheet, inPlay, players: 7 }).steps,
			g,
			characters
		);
		expect(steps.find((s) => s.id === 'blacklace')!.impaired).toMatchObject([
			{ seatId: seats[1], impairments: [{ reason: 'no-ability', source: { seatId: seats[0] } }] }
		]);
		expect(steps.find((s) => s.id === 'cardcounter')!.impaired).toBeUndefined();
	});
});

describe('Auditor', () => {
	// Auditor: info that is false because of
	// another character's ability counts; true info from a poisoned player does not.
	it('counts recorded abnormal info since dawn, and lists who and why', () => {
		const { session, ctx, seats } = castGame(
			['auditor', 'cardcounter', 'apothecary', 'outlaw', 'loner', 'pianoplayer'],
			add(5, 'apothecary', 'Poisoned')
		);
		const g0 = session.game;
		const pianoplayer = infoPicker(g0, seats[5], 'pianoplayer', characters)!;
		const cardcounter = infoPicker(g0, seats[1], 'cardcounter', characters)!;
		const name = { seat: (s: string) => s, character: (id: string) => id };
		// The poisoned Piano Player is told the truth: not abnormal.
		const truthful = infoRecord(
			pianoplayer,
			{ seats: [], number: pianoplayer.range!.truth },
			name,
			g0,
			characters
		);
		expect(truthful.abnormal).toBeUndefined();
		// The Card Counter is told 2, because the Loner registers as evil.
		const registered = infoRecord(cardcounter, { seats: [], number: 2 }, name, g0, characters);
		expect(registered.abnormal).toEqual([
			{ reason: 'registration', characterId: 'loner', seatId: seats[4] }
		]);
		const lie = infoRecord(pianoplayer, { seats: [], number: 2 }, name, g0, characters);
		const g = run(
			session,
			ctx,
			{ type: 'RecordNightInfo', seatId: seats[5], characterId: 'pianoplayer', ...truthful },
			{ type: 'RecordNightInfo', seatId: seats[1], characterId: 'cardcounter', ...registered },
			{ type: 'RecordNightInfo', seatId: seats[5], characterId: 'pianoplayer', ...lie }
		).game;
		const a = answerOf(g, seats[0], 'auditor', characters);
		expect(a).toMatchObject({ kind: 'number', value: 2, because: [seats[1], seats[5]] });
		expect(a.abnormal).toMatchObject([
			{ seatId: seats[1], characterId: 'cardcounter', causes: [{ reason: 'registration' }] },
			{
				seatId: seats[5],
				characterId: 'pianoplayer',
				causes: [{ reason: 'poisoned', characterId: 'apothecary', seatId: seats[2] }]
			}
		]);
		// A new day starts the count again.
		const next = run({ ...session, game: g }, ctx, { type: 'NewDay' }).game;
		expect(answerOf(next, seats[0], 'auditor', characters)).toMatchObject({ value: 0 });
	});

	// Liar King: false info because of the Liar King counts.
	it('a Liar King makes false Townsfolk info abnormal', () => {
		const { game: g, seats } = castGame([
			'barkeep',
			'gunfighter',
			'liarking',
			'hexer',
			'snakeoilseller'
		]);
		const picker = infoPicker(g, seats[0], 'barkeep', characters)!;
		expect(
			abnormalCauses(picker, { seats: [seats[1], seats[2]], characterId: 'snakeoilseller' })
		).toEqual([{ reason: 'false-info', characterId: 'liarking', seatId: seats[2] }]);
		expect(
			abnormalCauses(picker, { seats: [seats[1], seats[2]], characterId: 'gunfighter' })
		).toEqual([]);
	});

	it('does not count the Auditor’s own ability', () => {
		const { game: g, seats } = castGame(
			['auditor', 'cardcounter', 'apothecary', 'outlaw'],
			(s) => ({
				type: 'RecordNightInfo',
				seatId: s[0],
				characterId: 'auditor',
				text: 'Shown 3',
				abnormal: [{ reason: 'poisoned', characterId: 'apothecary', seatId: s[2] }]
			})
		);
		expect(abnormalSinceDawn(g, testCharacters)).toEqual([]);
		expect(answerOf(g, seats[0], 'auditor', characters)).toMatchObject({ value: 0 });
	});

	it('free-text answers take their causes from the waking player', () => {
		const { game: g, seats } = castGame(
			['coroner', 'cardcounter', 'apothecary', 'outlaw'],
			add(0, 'apothecary', 'Poisoned')
		);
		expect(answerCauses(answerOf(g, seats[0], 'coroner', characters))).toEqual([
			{ reason: 'poisoned', characterId: 'apothecary', seatId: seats[2] }
		]);
	});
});

// Trevor (2026-10-18): never one suggestion; every valid piece of information, with why.
describe('every valid piece of information', () => {
	const tb = [
		'barkeep',
		'gunfighter',
		'newlywed',
		'hiredhand',
		'apothecary',
		'outlaw',
		'cardcounter'
	];

	it('Barkeep: each Townsfolk with every player who may be shown beside them', () => {
		const { game: g, seats } = castGame(tb);
		const valid = validInformation(g, infoPicker(g, seats[0], 'barkeep', characters)!);
		expect(valid.map((v) => v.characterIds)).toEqual([
			['gunfighter'],
			['newlywed'],
			['cardcounter']
		]);
		const gunfighter = valid[0];
		expect(gunfighter).toMatchObject({ reason: 'true', target: seats[1] });
		expect(gunfighter.seats).toHaveLength(5);
		expect(gunfighter.seats).not.toContain(seats[0]);
		expect(gunfighter.seats).not.toContain(seats[1]);
	});

	it('a poisoned Card Counter: the true number, then every other number the evil players could make, marked', () => {
		const { game: g, seats } = castGame(
			['apothecary', 'cardcounter', 'railroadtycoon', 'outlaw', 'righthand'],
			(s) => ({
				type: 'AddReminder',
				seatId: s[1],
				reminder: { characterId: 'apothecary', label: 'Poisoned' }
			})
		);
		const valid = validInformation(g, infoPicker(g, seats[1], 'cardcounter', characters)!);
		expect(valid[0]).toEqual({ reason: 'true', number: 3, seats: [] });
		expect(valid.slice(1).map((v) => [v.reason, v.number])).toEqual([
			['unreliable', 0],
			['unreliable', 1],
			['unreliable', 2]
		]);
	});

	it('a poisoned Barkeep: the true pairs, and any other choice', () => {
		const { game: g, seats } = castGame(tb, (s) => ({
			type: 'AddReminder',
			seatId: s[0],
			reminder: { characterId: 'apothecary', label: 'Poisoned' }
		}));
		const valid = validInformation(g, infoPicker(g, seats[0], 'barkeep', characters)!);
		expect(valid.at(-1)).toEqual({ reason: 'unreliable', seats: [], anyOther: true });
		expect(valid.filter((v) => v.reason === 'true')).toHaveLength(3);
	});
});

// Homebrew characters built from the same rules as official ones: an Piano Player-like one learns
// its evil alive neighbours, an Gravedigger-like one
// the evil dead.
describe('custom characters', () => {
	function custom(raw: Record<string, unknown>) {
		const issues = new Issues();
		const character = parseCharacter(raw, '[0]', issues, { strict: false, scriptFields: true });
		expect(issues.list).toEqual([]);
		return new Map([...characters, [character!.id, character!]]);
	}

	it('learn first-night information through their rules block', () => {
		const all = custom({
			id: 'heartreader',
			name: 'Heart Reader',
			team: 'townsfolk',
			ability: 'You start knowing how many of your 2 alive neighbours are evil.',
			rules: { learns: { measure: 'evil-alive-neighbours' } }
		});
		const { game: g, seats } = castGame(['cardcounter', 'outlaw', 'apothecary']);
		const picker = infoPicker(g, seats[0], 'heartreader', all);
		expect(picker).toMatchObject({ kind: 'number', measure: 'evil-alive-neighbours' });
		expect(picker?.range?.truth).toBe(2);
		expect(infoPicker(g, seats[0], 'heartreader', characters)).toBeUndefined();
	});

	it('get a night answer through their rules block', () => {
		const all = custom({
			id: 'gravewatcher',
			name: 'Grave Watcher',
			team: 'townsfolk',
			ability: 'Each night*, you learn how many dead players are evil.',
			rules: { answers: { question: 'evil-dead' } }
		});
		const { game: g, seats } = castGame(['cardcounter', 'outlaw', 'apothecary'], (s) => ({
			type: 'SetDead',
			seatId: s[1],
			dead: true
		}));
		expect(nightAnswer(g, seats[0], 'gravewatcher', all)).toMatchObject({
			kind: 'number',
			value: 1
		});
		expect(nightAnswer(g, seats[0], 'gravewatcher', characters)).toBeUndefined();
	});
});
