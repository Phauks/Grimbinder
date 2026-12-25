import { describe, expect, it } from 'vitest';
import { editionScript, loadScript, toScript } from '#lib/core/data/index.ts';
import { createGame, dispatch, type EngineContext } from '#lib/core/engine/index.ts';
import { characterLookup } from '#lib/core/model/index.ts';
import type { ReminderLabel } from '#lib/core/data/index.ts';
import { testGameCharacters, testGameData } from '#lib/core/testing/game-data.ts';
import { scenario } from '#lib/core/testing/scenario.ts';
import {
	bankOwners,
	bankReminders,
	byLabel,
	canAddCopy,
	copiedLook,
	handReminder,
	extraReminders,
	reminderCopies,
	stepReminders,
	stepFocusOf,
	stepTokenCharacter,
	reminderCopiesLeft,
	reminderGroups,
	reminderKey,
	tokenRows,
	isGeneric,
	looksLike,
	tokenLabel
} from './reminders.ts';
import { placingAlignment } from '#lib/features/grimoire/board.ts';
import { GENERIC_REMINDER_ID } from '#lib/core/model/index.ts';

const data = testGameData();
const script = toScript(editionScript('tb', data)!);
const characters = characterLookup(data, script);
let n = 0;
const ctx: EngineContext = { characters, newId: () => `id${++n}`, now: () => 0, random: () => 0 };

function game() {
	let session = createGame({ type: 'CreateGame', script, playerCount: 5 }, ctx);
	if (!session.ok) throw new Error();
	const seat = session.session.game.seating[0];
	session = dispatch(
		session.session,
		{ type: 'AssignCharacter', seatId: seat, characterId: 'apothecary' },
		ctx
	);
	if (!session.ok) throw new Error();
	return session.session.game;
}

describe('reminderGroups', () => {
	// Drunk : "Is The Impostor" is a global reminder.
	it('offers characters in play, and only global reminders of those never in the bag', () => {
		const groups = reminderGroups(game(), characters);
		const ids = groups.map((g) => g.character.id);
		// Trouble Brewing lists the Drunk (an Outsider) before the Apothecary (a Minion).
		expect(ids.indexOf('impostor')).toBeLessThan(ids.indexOf('apothecary'));
		expect(groups.find((g) => g.character.id === 'apothecary')?.labels).toEqual(['Poisoned']);
		// Tokens given out by hand: any player may secretly be the Drunk.
		expect(groups.find((g) => g.character.id === 'impostor')?.labels).toEqual(['Is The Impostor']);
		expect(groups.some((g) => g.character.id === 'barkeep')).toBe(false);
	});
	// Drunk : the Drunk's player is shown a Townsfolk, so
	// the Drunk is in play only when the Storyteller chose it (Trevor, 2026-10-18: "Is The
	// Drunk" was offered before the bag was set up).
	it('offers no Drunk on an empty board, or when the bag has none', () => {
		const created = createGame({ type: 'CreateGame', script, playerCount: 5 }, ctx);
		if (!created.ok) throw new Error();
		const empty = created.session.game;
		const has = (g: typeof empty) =>
			reminderGroups(g, characters).some((x) => x.character.id === 'impostor');
		expect(has(empty)).toBe(false);
		const bag = { tiles: {}, order: [], includeTravellers: false };
		expect(has({ ...game(), bag })).toBe(false);
		const drunk = { characterId: 'impostor', label: 'Is The Impostor' } as const;
		expect(has({ ...empty, bag: { ...bag, unseated: [drunk] } })).toBe(true);
	});
	// Trevor (2026-10-16): Catfishing offered "Is The Jack of All Trades" with no Jack of All Trades in play.
	// Jack of All Trades : the reminder marks a Jack of All Trades who
	// has gained an ability, so it only matters once one is in play.
	it('offers no "Is The Jack of All Trades" for a Jack of All Trades only on the script', () => {
		const loaded = loadScript(
			[
				{ id: '_meta', name: 'Catfishing' },
				'jackofalltrades',
				'babyinthebasket',
				'cardcounter',
				'outlaw'
			],
			data
		).script!;
		const cat = toScript(loaded);
		const created = createGame(
			{ type: 'CreateGame', script: cat, playerCount: 5 },
			{ ...ctx, characters: characterLookup(data, cat) }
		);
		if (!created.ok) throw new Error();
		const groups = reminderGroups(created.session.game, characterLookup(data, cat));
		expect(groups.some((g) => g.character.id === 'jackofalltrades')).toBe(false);
		// Baby in the Basket : never in the bag and no player is
		// dealt it, so its "Is The Demon" babysitter reminder stays on offer.
		expect(groups.find((g) => g.character.id === 'babyinthebasket')?.labels).toContain(
			'Is The Beast'
		);
	});
	it('counts a true character under another token as in play', () => {
		let g = game();
		const seat = g.seating[1];
		for (const command of [
			{ type: 'AssignCharacter', seatId: seat, characterId: 'barkeep' },
			{
				type: 'AddReminder',
				seatId: seat,
				reminder: { characterId: 'impostor', label: 'Is The Impostor' }
			}
		] as const) {
			const result = dispatch({ log: { entries: [], cursor: 0 }, game: g }, command, ctx);
			if (!result.ok) throw new Error(result.error.message);
			g = result.session.game;
		}
		const groups = reminderGroups(g, characters);
		expect(groups.find((x) => x.character.id === 'barkeep')?.labels).toEqual(['Citizen', 'Wrong']);
		expect(groups.some((x) => x.character.id === 'impostor')).toBe(true);
		expect(groups.some((x) => x.character.id === 'cardcounter')).toBe(false);
	});
});

describe('reminderCopiesLeft', () => {
	// Reminder tokens come in the numbers TPI lists them: "Poisoned" once per Apothecary.
	it('uses a token up once placed, and gives a second Apothecary its own', () => {
		let g = game();
		const key = reminderKey({ characterId: 'apothecary', label: 'Poisoned' });
		expect(reminderCopiesLeft(g, characters).get(key)).toBe(1);
		const run = (command: Parameters<typeof dispatch>[1]) => {
			const result = dispatch({ log: { entries: [], cursor: 0 }, game: g }, command, ctx);
			if (!result.ok) throw new Error(result.error.message);
			g = result.session.game;
		};
		run({
			type: 'AddReminder',
			seatId: g.seating[2],
			reminder: { characterId: 'apothecary', label: 'Poisoned' }
		});
		expect(reminderCopiesLeft(g, characters).get(key)).toBe(0);
		run({ type: 'AssignCharacter', seatId: g.seating[3], characterId: 'apothecary' });
		expect(reminderCopiesLeft(g, characters).get(key)).toBe(1);
	});
	it('counts an extra copy while it is on the board, and never goes below none left', () => {
		let g = game();
		const key = reminderKey({ characterId: 'apothecary', label: 'Poisoned' });
		for (const seatId of [g.seating[2], g.seating[3]]) {
			const result = dispatch(
				{ log: { entries: [], cursor: 0 }, game: g },
				{ type: 'AddReminder', seatId, reminder: { characterId: 'apothecary', label: 'Poisoned' } },
				ctx
			);
			if (!result.ok) throw new Error(result.error.message);
			g = result.session.game;
		}
		expect(reminderCopies(g, characters).get(key)).toBe(2);
		expect(reminderCopiesLeft(g, characters).get(key)).toBe(0);
	});
	// Trevor (2026-10-20): a duplicate lands in the bank, as one more copy left to place.
	it('adds the copies the Storyteller put in the bank', () => {
		const g = game();
		const key = reminderKey({ characterId: 'apothecary', label: 'Poisoned' });
		const bank = new Map([[key, 2]]);
		expect(reminderCopies(g, characters, undefined, bank).get(key)).toBe(3);
		expect(reminderCopiesLeft(g, characters, undefined, bank).get(key)).toBe(3);
		// Two of the three are beyond what the game gives, marked in the bank (Trevor, 2026-10-22).
		const poisoned = bankReminders(g, characters, undefined, true, undefined, bank).find(
			(r) => r.label === 'Poisoned'
		);
		expect(poisoned).toMatchObject({ left: 3, extra: 2 });
	});
	// Trevor (2026-10-18): Duplicate reminder makes a new token; it never takes the bank's.
	it("leaves the bank's copies alone for a duplicate, which is always extra", () => {
		let g = game();
		const key = reminderKey({ characterId: 'apothecary', label: 'Poisoned' });
		const run = (command: Parameters<typeof dispatch>[1]) => {
			const result = dispatch({ log: { entries: [], cursor: 0 }, game: g }, command, ctx);
			if (!result.ok) throw new Error(result.error.message);
			g = result.session.game;
		};
		// A second Apothecary: the game gives two Poisoned tokens.
		run({ type: 'AssignCharacter', seatId: g.seating[3], characterId: 'apothecary' });
		const poisoned = { characterId: 'apothecary', label: 'Poisoned' };
		run({ type: 'AddReminder', seatId: g.seating[2], reminder: poisoned });
		run({ type: 'AddReminder', seatId: g.seating[2], reminder: poisoned });
		const copy = g.seats[g.seating[2]].reminders.at(-1)!.reminderId;
		const copies = new Set([copy]);
		expect(reminderCopiesLeft(g, characters).get(key)).toBe(0);
		expect(reminderCopiesLeft(g, characters, copies).get(key)).toBe(1);
		expect(bankReminders(g, characters, undefined, true, copies)).toContainEqual(
			expect.objectContaining({ ...poisoned, left: 1 })
		);
		expect(extraReminders(g, characters, copies)).toEqual(copies);
	});
});

describe('canAddCopy', () => {
	it("offers extra copies for a script's own characters only", () => {
		expect(canAddCopy(characters.get('apothecary'))).toBe(false);
		expect(canAddCopy({ ...characters.get('apothecary')!, edition: undefined })).toBe(true);
		expect(canAddCopy(undefined)).toBe(false);
	});
});

describe('bankReminders', () => {
	const run = (g: ReturnType<typeof game>, command: Parameters<typeof dispatch>[1]) => {
		const result = dispatch({ log: { entries: [], cursor: 0 }, game: g }, command, ctx);
		if (!result.ok) throw new Error(result.error.message);
		return result.session.game;
	};
	it('holds every reminder still off the board, and loses one once it is placed', () => {
		let g = game();
		const poisoned = {
			characterId: 'apothecary',
			label: 'Poisoned',
			left: 1,
			extra: 0,
			now: false
		};
		expect(bankReminders(g, characters)).toContainEqual(poisoned);
		g = run(g, {
			type: 'AddReminder',
			seatId: g.seating[2],
			reminder: { characterId: 'apothecary', label: 'Poisoned' }
		});
		expect(bankReminders(g, characters)).not.toContainEqual(poisoned);
	});
	it("puts the walked-through character's reminders first", () => {
		let g = game();
		g = run(g, { type: 'AssignCharacter', seatId: g.seating[1], characterId: 'deputy' });
		// Script order otherwise: the Deputy (a Townsfolk) before the Apothecary.
		expect(bankReminders(g, characters)[0].characterId).toBe('deputy');
		expect(bankReminders(g, characters)[0].now).toBe(false);
		expect(
			bankReminders(g, characters, stepReminders('deputy', 'other', characters.get('deputy')))[0]
		).toMatchObject({
			characterId: 'deputy',
			label: 'Safe',
			now: true
		});
	});
	it("can mark the step's reminders in their usual place instead (Trevor, 2026-10-17)", () => {
		let g = game();
		g = run(g, { type: 'AssignCharacter', seatId: g.seating[1], characterId: 'deputy' });
		g = run(g, { type: 'AssignCharacter', seatId: g.seating[2], characterId: 'apothecary' });
		const focus = stepReminders('apothecary', 'other', characters.get('apothecary'));
		expect(bankReminders(g, characters, focus)[0].characterId).toBe('apothecary');
		const kept = bankReminders(g, characters, focus, false);
		expect(kept[0]).toMatchObject({ characterId: 'deputy', now: false });
		expect(kept.find((r) => r.characterId === 'apothecary')?.now).toBe(true);
	});
	// Godparent : her grandchild's death kills her,
	// which can only happen after the first night.
	it("marks every reminder of a script's own character, which has no night data", () => {
		const merchant = {
			...characters.get('apothecary')!,
			id: 'merchant',
			edition: undefined,
			rules: undefined,
			reminders: ['Chosen', 'Paid'],
			remindersGlobal: []
		};
		expect(stepReminders('merchant', 'other', merchant).labels).toEqual(['Chosen', 'Paid']);
		// An official character keeps its night data even when given.
		expect(stepReminders('deputy', 'first', characters.get('deputy')).labels).toEqual([]);
	});
	it('marks only the reminders the step can use that night', () => {
		expect(stepReminders('cattlerustler', 'first', characters.get('cattlerustler')).labels).toEqual(
			[]
		);
		expect(stepReminders('cattlerustler', 'other', characters.get('cattlerustler')).labels).toEqual(
			['Dead']
		);
	});
});

describe('byLabel', () => {
	it('sorts names alphabetically, with numbers in order', () => {
		expect(['Drunk 10', 'Wrong', 'Drunk 2', 'drunk 1'].sort(byLabel)).toEqual([
			'drunk 1',
			'Drunk 2',
			'Drunk 10',
			'Wrong'
		]);
	});
});

describe('extraReminders', () => {
	// Trevor (2026-10-18): a duplicated reminder beyond the copies the game gives is marked.
	it('marks the copies placed after the ones the game gives', () => {
		let g = game();
		const ids: string[] = [];
		for (const seatId of [g.seating[2], g.seating[3]]) {
			const result = dispatch(
				{ log: { entries: [], cursor: 0 }, game: g },
				{ type: 'AddReminder', seatId, reminder: { characterId: 'apothecary', label: 'Poisoned' } },
				ctx
			);
			if (!result.ok) throw new Error(result.error.message);
			g = result.session.game;
			ids.push(g.seats[seatId].reminders.at(-1)!.reminderId);
		}
		expect([...extraReminders(g, characters)]).toEqual([ids[1]]);
	});
});

describe('the generic reminder', () => {
	// Trevor (2026-10-18): a plain ∞ reminder, as many as needed, with optional text.
	it('is never counted or marked as an extra copy, and shows its text or ∞', () => {
		let g = game();
		for (const seatId of g.seating.slice(0, 3)) {
			const result = dispatch(
				{ log: { entries: [], cursor: 0 }, game: g },
				{ type: 'AddReminder', seatId, reminder: { characterId: GENERIC_REMINDER_ID, label: '' } },
				ctx
			);
			if (!result.ok) throw new Error(result.error.message);
			g = result.session.game;
		}
		expect(extraReminders(g, characters).size).toBe(0);
		expect(
			reminderCopiesLeft(g, characters).has(
				reminderKey({ characterId: GENERIC_REMINDER_ID, label: '' })
			)
		).toBe(false);
		const [placed] = g.seats[g.seating[0]].reminders;
		expect(isGeneric(placed)).toBe(true);
		expect(tokenLabel(placed)).toBe('∞');
		expect(tokenLabel({ ...placed, note: 'Chose Sam' })).toBe('Chose Sam');
		expect(tokenLabel({ characterId: 'apothecary', label: 'Poisoned' } as never)).toBe('Poisoned');
	});
});

describe('bankOwners', () => {
	// Trevor (2026-10-19): two Imps, one good and one evil, each have their own "Dead" token,
	// in their own colour (Outlaw lists one "Dead" token).
	it("gives each seat holding the character its own copies, in that seat's colour", () => {
		let g = game();
		const run = (command: Parameters<typeof dispatch>[1]) => {
			const result = dispatch({ log: { entries: [], cursor: 0 }, game: g }, command, ctx);
			if (!result.ok) throw new Error(result.error.message);
			g = result.session.game;
		};
		const [, evil, , good] = g.seating;
		run({ type: 'AssignCharacter', seatId: evil, characterId: 'outlaw' });
		run({ type: 'AssignCharacter', seatId: good, characterId: 'outlaw' });
		run({ type: 'SetAlignment', seatId: good, alignment: 'good' });
		const dead = { characterId: 'outlaw', label: 'Dead' } as const;
		const left = () => reminderCopiesLeft(g, characters).get(reminderKey(dead)) ?? 0;
		expect(bankOwners(g, characters, dead, left())).toEqual([
			{ ownerSeatId: evil, count: 1 },
			{ ownerSeatId: good, count: 1 }
		]);
		expect(placingAlignment(g, { ...dead, ownerSeatId: good }, characters)).toBe('good');
		expect(placingAlignment(g, { ...dead, ownerSeatId: evil }, characters)).toBe('evil');

		// The good Outlaw's token is placed: only the evil Outlaw's is left, and the placed one keeps
		// its owner.
		run({ type: 'AddReminder', seatId: g.seating[4], reminder: { ...dead, ownerSeatId: good } });
		expect(g.seats[g.seating[4]].reminders[0].ownerSeatId).toBe(good);
		expect(bankOwners(g, characters, dead, left())).toEqual([{ ownerSeatId: evil, count: 1 }]);
	});
	it('belongs to no one with the character on one seat, and drops an unknown owner', () => {
		let g = game();
		const poisoned = { characterId: 'apothecary', label: 'Poisoned' } as const;
		expect(bankOwners(g, characters, poisoned, 1)).toEqual([{ count: 1 }]);
		const result = dispatch(
			{ log: { entries: [], cursor: 0 }, game: g },
			{
				type: 'AddReminder',
				seatId: g.seating[2],
				reminder: { ...poisoned, ownerSeatId: 'no-such-seat' }
			},
			ctx
		);
		if (!result.ok) throw new Error(result.error.message);
		g = result.session.game;
		expect(g.seats[g.seating[2]].reminders[0]).not.toHaveProperty('ownerSeatId');
	});
});

describe('copiedLook', () => {
	it("copies a generic reminder's text and look, and a character reminder's words", () => {
		const generic = {
			characterId: GENERIC_REMINDER_ID,
			label: '' as ReminderLabel,
			note: 'Red herring',
			symbol: 'ph:star',
			symbolColour: 'gold' as const,
			symbolFill: true as const
		};
		expect(copiedLook(generic)).toEqual({
			note: 'Red herring',
			symbol: 'ph:star',
			symbolColour: 'gold',
			symbolFill: true
		});
		const poisoned = { characterId: 'apothecary', label: 'Poisoned' as ReminderLabel };
		expect(copiedLook(poisoned)).toEqual({ note: 'Poisoned', like: poisoned });
		// A copy of a copy keeps the character reminder it stands for.
		const copy = { characterId: GENERIC_REMINDER_ID, label: '' as ReminderLabel, like: poisoned };
		expect(copiedLook(copy)).toMatchObject({ like: poisoned });
		expect(handReminder(copy)).toEqual(poisoned);
		expect(handReminder(poisoned)).toBe(poisoned);
	});
});

describe('stepTokenCharacter (M50)', () => {
	const data = testGameData();
	const characters = characterLookup(data, toScript(editionScript('tb', data)!));
	it("places the borrowed character's tokens on a gained step, the holder's otherwise", () => {
		const cardcounter = characters.get('cardcounter')!;
		const step = { character: cardcounter, gained: { characterId: 'deputy' } } as Parameters<
			typeof stepTokenCharacter
		>[0];
		expect(stepTokenCharacter(step, characters)?.id).toBe('deputy');
		expect(stepFocusOf(step, 'other', characters)?.characterId).toBe('deputy');
		expect(stepTokenCharacter({ character: cardcounter }, characters)?.id).toBe('cardcounter');
	});
});

describe('a placed ∞ copy that still looks like its token', () => {
	// Trevor (2026-11-10, option B): deleting a token can take its copies off the seats too.
	const token = { note: 'Claims Card Counter', symbol: 'ph:star', symbolColour: 'blue' as const };
	it('matches words, symbol, colour and fill', () => {
		expect(looksLike({ ...token }, token)).toBe(true);
		expect(looksLike({ ...token, symbolFill: undefined }, token)).toBe(true);
	});
	it('leaves a copy changed since it was placed', () => {
		expect(looksLike({ ...token, note: 'Claims Piano Player' }, token)).toBe(false);
		expect(looksLike({ ...token, symbolColour: 'red' }, token)).toBe(false);
		expect(looksLike({ ...token, symbolFill: true }, token)).toBe(false);
		expect(looksLike({}, token)).toBe(false);
	});
});

// Coffee Wagon
describe('a player who acts twice has a second set of tokens', () => {
	const all = testGameCharacters();
	const placing = [...all.values()].filter(
		(c) =>
			c.edition &&
			c.id !== 'coffeewagon' &&
			// Its numbered tokens stand for the Outsiders' abilities it has, never in the bank.
			c.id !== 'mountainman' &&
			c.type !== 'fabled' &&
			c.type !== 'loric' &&
			(['first', 'other'] as const).some((night) =>
				// Its own tokens: the Mountain Man's step places those of the Outsiders it has.
				stepReminders(c.id, night, c).labels.some((l) =>
					[...c.reminders, ...c.remindersGlobal].includes(l)
				)
			)
	);

	it('covers every official character whose night step places its tokens', () => {
		expect(placing.map((c) => c.id)).toContain('stagemanager');
		expect(placing.length).toBeGreaterThan(50);
	});

	it.each(placing.map((c) => [c.id, c] as const))('%s', (id, c) => {
		const cast = [
			id,
			'coffeewagon',
			...['cardcounter', 'pianoplayer', 'deputy'].filter((x) => x !== id)
		];
		const s = scenario(cast);
		const twice = s.reminder(id, 'coffeewagon', 'Acts Twice');
		const labels = new Set(
			(['first', 'other'] as const).flatMap((night) => stepReminders(id, night, c).labels)
		);
		for (const label of labels) {
			const key = reminderKey({ characterId: id, label });
			const once = reminderCopies(s.game, s.characters).get(key) ?? 1;
			expect(reminderCopies(twice.game, twice.characters).get(key), label).toBe(once * 2);
		}
	});

	it('loses the second set once the Acts Twice token is gone', () => {
		const s = scenario(['stagemanager', 'coffeewagon', 'cardcounter', 'pianoplayer', 'deputy']);
		const key = reminderKey({ characterId: 'stagemanager', label: 'Bluffing' });
		const twice = s.reminder('stagemanager', 'coffeewagon', 'Acts Twice');
		expect(reminderCopies(twice.game, twice.characters).get(key)).toBe(2);
		expect(reminderCopies(twice.newDay().dusk().game, s.characters).get(key)).toBe(1);
	});

	it('keeps a second token that is already on the board', () => {
		const s = scenario(['stagemanager', 'coffeewagon', 'cardcounter', 'pianoplayer', 'deputy'])
			.reminder('stagemanager', 'coffeewagon', 'Acts Twice')
			.reminder('cardcounter', 'stagemanager', 'Bluffing')
			.reminder('pianoplayer', 'stagemanager', 'Bluffing')
			.newDay()
			.dusk();
		const key = reminderKey({ characterId: 'stagemanager', label: 'Bluffing' });
		expect(reminderCopies(s.game, s.characters).get(key)).toBe(2);
	});

	it('is not given to a player whose Coffee Wagon is poisoned', () => {
		const s = scenario(['stagemanager', 'coffeewagon', 'cardcounter', 'pianoplayer', 'apothecary'])
			.reminder('stagemanager', 'coffeewagon', 'Acts Twice')
			.poisoned('coffeewagon');
		const key = reminderKey({ characterId: 'stagemanager', label: 'Bluffing' });
		expect(reminderCopies(s.game, s.characters).get(key)).toBe(1);
	});
});

// Trevor, 2026-12-23: a character may choose "any number, or fractional (half rounded up)", and
// its night step has that many reminders to place.
describe('a character that chooses several players', () => {
	function willow(chooses: object, reminders = ['Drunk']) {
		const entry = {
			id: 'willow',
			name: 'Willow',
			team: 'townsfolk',
			ability: 'Each night, choose players.',
			reminders,
			rules: { chooses }
		};
		const loaded = loadScript(
			[{ id: '_meta', name: 'Lane' }, entry, 'cardcounter', 'outlaw'],
			data
		);
		if (!loaded.script) throw new Error();
		const custom = toScript(loaded.script);
		const lookup = characterLookup(data, custom);
		const context = { ...ctx, characters: lookup };
		let made = createGame({ type: 'CreateGame', script: custom, playerCount: 7 }, context);
		if (!made.ok) throw new Error();
		const seating = made.session.game.seating;
		const run = (command: Parameters<typeof dispatch>[1]) => {
			if (!made.ok) throw new Error();
			made = dispatch(made.session, command, context);
			if (!made.ok) throw new Error();
			return made.session.game;
		};
		run({ type: 'AssignCharacter', seatId: seating[0], characterId: 'willow' });
		const character = lookup.get('willow')!;
		const place = (seat: number) =>
			run({
				type: 'AddReminder',
				seatId: seating[seat],
				reminder: { characterId: 'willow', label: 'Drunk' }
			});
		const kill = (seat: number) => run({ type: 'SetDead', seatId: seating[seat], dead: true });
		const rows = () => {
			if (!made.ok) throw new Error();
			const { game: g } = made.session;
			return tokenRows(g, character, reminderCopies(g, lookup));
		};
		const now = () => {
			if (!made.ok) throw new Error();
			return made.session.game;
		};
		return { lookup, place, kill, rows, now };
	}

	it('has a row for each of a number', () => {
		expect(willow({ who: 'players', count: 3 }).rows()).toHaveLength(3);
	});

	it('has half the alive players, rounded up, and follows a death', () => {
		const w = willow({ who: 'alive', count: 'half' });
		expect(w.rows()).toHaveLength(4);
		for (const seat of [1, 2, 3, 4]) w.place(seat);
		expect(w.rows().every((r) => r.at)).toBe(true);
		w.kill(6);
		// Half of 6 is 3: the 4 placed stay, none marked as an extra copy.
		expect(w.rows()).toHaveLength(4);
		expect(extraReminders(w.now(), w.lookup).size).toBe(0);
	});

	it('always has one more to place for any number', () => {
		const w = willow({ who: 'players', count: 'any' });
		expect(w.rows()).toHaveLength(1);
		w.place(1);
		w.place(2);
		expect(w.rows()).toHaveLength(3);
		const [left] = bankReminders(w.now(), w.lookup).filter((r) => r.characterId === 'willow');
		expect(left).toMatchObject({ left: 1, extra: 0 });
	});

	it('counts only the reminder that marks the choice', () => {
		const two = willow({ who: 'players', count: 2, token: 'Drunk' }, ['Lit', 'Drunk']);
		expect(two.rows().map((r) => r.label)).toEqual(['Lit', 'Drunk', 'Drunk']);
	});
});
