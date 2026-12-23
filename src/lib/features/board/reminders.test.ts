import { describe, expect, it } from 'vitest';
import { editionScript, loadScript, toScript } from '#lib/core/data/index.ts';
import { createGame, dispatch, type EngineContext } from '#lib/core/engine/index.ts';
import { characterLookup } from '#lib/core/model/index.ts';
import type { ReminderLabel } from '#lib/core/data/index.ts';
import { committedCharacters, committedGameData } from '#lib/core/testing/committed-data.ts';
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

const data = committedGameData();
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
		{ type: 'AssignCharacter', seatId: seat, characterId: 'poisoner' },
		ctx
	);
	if (!session.ok) throw new Error();
	return session.session.game;
}

describe('reminderGroups', () => {
	// https://wiki.bloodontheclocktower.com/Drunk : "Is The Drunk" is a global reminder.
	it('offers characters in play, and only global reminders of those never in the bag', () => {
		const groups = reminderGroups(game(), characters);
		const ids = groups.map((g) => g.character.id);
		// Trouble Brewing lists the Drunk (an Outsider) before the Poisoner (a Minion).
		expect(ids.indexOf('drunk')).toBeLessThan(ids.indexOf('poisoner'));
		expect(groups.find((g) => g.character.id === 'poisoner')?.labels).toEqual(['Poisoned']);
		// Tokens given out by hand: any player may secretly be the Drunk.
		expect(groups.find((g) => g.character.id === 'drunk')?.labels).toEqual(['Is The Drunk']);
		expect(groups.some((g) => g.character.id === 'washerwoman')).toBe(false);
	});
	// https://wiki.bloodontheclocktower.com/Drunk : the Drunk's player is shown a Townsfolk, so
	// the Drunk is in play only when the Storyteller chose it (Trevor, 2026-10-18: "Is The
	// Drunk" was offered before the bag was set up).
	it('offers no Drunk on an empty board, or when the bag has none', () => {
		const created = createGame({ type: 'CreateGame', script, playerCount: 5 }, ctx);
		if (!created.ok) throw new Error();
		const empty = created.session.game;
		const has = (g: typeof empty) =>
			reminderGroups(g, characters).some((x) => x.character.id === 'drunk');
		expect(has(empty)).toBe(false);
		const bag = { tiles: {}, order: [], includeTravellers: false };
		expect(has({ ...game(), bag })).toBe(false);
		const drunk = { characterId: 'drunk', label: 'Is The Drunk' } as const;
		expect(has({ ...empty, bag: { ...bag, unseated: [drunk] } })).toBe(true);
	});
	// Trevor (2026-10-16): Catfishing offered "Is The Philosopher" with no Philosopher in play.
	// https://wiki.bloodontheclocktower.com/Philosopher : the reminder marks a Philosopher who
	// has gained an ability, so it only matters once one is in play.
	it('offers no "Is The Philosopher" for a Philosopher only on the script', () => {
		const loaded = loadScript(
			[{ id: '_meta', name: 'Catfishing' }, 'philosopher', 'lilmonsta', 'chef', 'imp'],
			data
		).script!;
		const cat = toScript(loaded);
		const created = createGame(
			{ type: 'CreateGame', script: cat, playerCount: 5 },
			{ ...ctx, characters: characterLookup(data, cat) }
		);
		if (!created.ok) throw new Error();
		const groups = reminderGroups(created.session.game, characterLookup(data, cat));
		expect(groups.some((g) => g.character.id === 'philosopher')).toBe(false);
		// https://wiki.bloodontheclocktower.com/Lil%27_Monsta : never in the bag and no player is
		// dealt it, so its "Is The Demon" babysitter reminder stays on offer.
		expect(groups.find((g) => g.character.id === 'lilmonsta')?.labels).toContain('Is The Demon');
	});
	it('counts a true character under another token as in play', () => {
		let g = game();
		const seat = g.seating[1];
		for (const command of [
			{ type: 'AssignCharacter', seatId: seat, characterId: 'washerwoman' },
			{
				type: 'AddReminder',
				seatId: seat,
				reminder: { characterId: 'drunk', label: 'Is The Drunk' }
			}
		] as const) {
			const result = dispatch({ log: { entries: [], cursor: 0 }, game: g }, command, ctx);
			if (!result.ok) throw new Error(result.error.message);
			g = result.session.game;
		}
		const groups = reminderGroups(g, characters);
		expect(groups.find((x) => x.character.id === 'washerwoman')?.labels).toEqual([
			'Townsfolk',
			'Wrong'
		]);
		expect(groups.some((x) => x.character.id === 'drunk')).toBe(true);
		expect(groups.some((x) => x.character.id === 'chef')).toBe(false);
	});
});

describe('reminderCopiesLeft', () => {
	// Reminder tokens come in the numbers TPI lists them: "Poisoned" once per Poisoner.
	it('uses a token up once placed, and gives a second Poisoner its own', () => {
		let g = game();
		const key = reminderKey({ characterId: 'poisoner', label: 'Poisoned' });
		expect(reminderCopiesLeft(g, characters).get(key)).toBe(1);
		const run = (command: Parameters<typeof dispatch>[1]) => {
			const result = dispatch({ log: { entries: [], cursor: 0 }, game: g }, command, ctx);
			if (!result.ok) throw new Error(result.error.message);
			g = result.session.game;
		};
		run({
			type: 'AddReminder',
			seatId: g.seating[2],
			reminder: { characterId: 'poisoner', label: 'Poisoned' }
		});
		expect(reminderCopiesLeft(g, characters).get(key)).toBe(0);
		run({ type: 'AssignCharacter', seatId: g.seating[3], characterId: 'poisoner' });
		expect(reminderCopiesLeft(g, characters).get(key)).toBe(1);
	});
	it('counts an extra copy while it is on the board, and never goes below none left', () => {
		let g = game();
		const key = reminderKey({ characterId: 'poisoner', label: 'Poisoned' });
		for (const seatId of [g.seating[2], g.seating[3]]) {
			const result = dispatch(
				{ log: { entries: [], cursor: 0 }, game: g },
				{ type: 'AddReminder', seatId, reminder: { characterId: 'poisoner', label: 'Poisoned' } },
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
		const key = reminderKey({ characterId: 'poisoner', label: 'Poisoned' });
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
		const key = reminderKey({ characterId: 'poisoner', label: 'Poisoned' });
		const run = (command: Parameters<typeof dispatch>[1]) => {
			const result = dispatch({ log: { entries: [], cursor: 0 }, game: g }, command, ctx);
			if (!result.ok) throw new Error(result.error.message);
			g = result.session.game;
		};
		// A second Poisoner: the game gives two Poisoned tokens.
		run({ type: 'AssignCharacter', seatId: g.seating[3], characterId: 'poisoner' });
		const poisoned = { characterId: 'poisoner', label: 'Poisoned' };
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
		expect(canAddCopy(characters.get('poisoner'))).toBe(false);
		expect(canAddCopy({ ...characters.get('poisoner')!, edition: undefined })).toBe(true);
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
		const poisoned = { characterId: 'poisoner', label: 'Poisoned', left: 1, extra: 0, now: false };
		expect(bankReminders(g, characters)).toContainEqual(poisoned);
		g = run(g, {
			type: 'AddReminder',
			seatId: g.seating[2],
			reminder: { characterId: 'poisoner', label: 'Poisoned' }
		});
		expect(bankReminders(g, characters)).not.toContainEqual(poisoned);
	});
	it("puts the walked-through character's reminders first", () => {
		let g = game();
		g = run(g, { type: 'AssignCharacter', seatId: g.seating[1], characterId: 'monk' });
		// Script order otherwise: the Monk (a Townsfolk) before the Poisoner.
		expect(bankReminders(g, characters)[0].characterId).toBe('monk');
		expect(bankReminders(g, characters)[0].now).toBe(false);
		expect(
			bankReminders(g, characters, stepReminders('monk', 'other', characters.get('monk')))[0]
		).toMatchObject({
			characterId: 'monk',
			label: 'Safe',
			now: true
		});
	});
	it("can mark the step's reminders in their usual place instead (Trevor, 2026-10-17)", () => {
		let g = game();
		g = run(g, { type: 'AssignCharacter', seatId: g.seating[1], characterId: 'monk' });
		g = run(g, { type: 'AssignCharacter', seatId: g.seating[2], characterId: 'poisoner' });
		const focus = stepReminders('poisoner', 'other', characters.get('poisoner'));
		expect(bankReminders(g, characters, focus)[0].characterId).toBe('poisoner');
		const kept = bankReminders(g, characters, focus, false);
		expect(kept[0]).toMatchObject({ characterId: 'monk', now: false });
		expect(kept.find((r) => r.characterId === 'poisoner')?.now).toBe(true);
	});
	// https://wiki.bloodontheclocktower.com/Grandmother : her grandchild's death kills her,
	// which can only happen after the first night.
	it("marks every reminder of a script's own character, which has no night data", () => {
		const merchant = {
			...characters.get('poisoner')!,
			id: 'merchant',
			edition: undefined,
			rules: undefined,
			reminders: ['Chosen', 'Paid'],
			remindersGlobal: []
		};
		expect(stepReminders('merchant', 'other', merchant).labels).toEqual(['Chosen', 'Paid']);
		// An official character keeps its night data even when given.
		expect(stepReminders('monk', 'first', characters.get('monk')).labels).toEqual([]);
	});
	it('marks only the reminders the step can use that night', () => {
		expect(stepReminders('grandmother', 'first', characters.get('grandmother')).labels).toEqual([]);
		expect(stepReminders('grandmother', 'other', characters.get('grandmother')).labels).toEqual([
			'Dead'
		]);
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
				{ type: 'AddReminder', seatId, reminder: { characterId: 'poisoner', label: 'Poisoned' } },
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
		expect(tokenLabel({ characterId: 'poisoner', label: 'Poisoned' } as never)).toBe('Poisoned');
	});
});

describe('bankOwners', () => {
	// Trevor (2026-10-19): two Imps, one good and one evil, each have their own "Dead" token,
	// in their own colour (https://wiki.bloodontheclocktower.com/Imp lists one "Dead" token).
	it("gives each seat holding the character its own copies, in that seat's colour", () => {
		let g = game();
		const run = (command: Parameters<typeof dispatch>[1]) => {
			const result = dispatch({ log: { entries: [], cursor: 0 }, game: g }, command, ctx);
			if (!result.ok) throw new Error(result.error.message);
			g = result.session.game;
		};
		const [, evil, , good] = g.seating;
		run({ type: 'AssignCharacter', seatId: evil, characterId: 'imp' });
		run({ type: 'AssignCharacter', seatId: good, characterId: 'imp' });
		run({ type: 'SetAlignment', seatId: good, alignment: 'good' });
		const dead = { characterId: 'imp', label: 'Dead' } as const;
		const left = () => reminderCopiesLeft(g, characters).get(reminderKey(dead)) ?? 0;
		expect(bankOwners(g, characters, dead, left())).toEqual([
			{ ownerSeatId: evil, count: 1 },
			{ ownerSeatId: good, count: 1 }
		]);
		expect(placingAlignment(g, { ...dead, ownerSeatId: good }, characters)).toBe('good');
		expect(placingAlignment(g, { ...dead, ownerSeatId: evil }, characters)).toBe('evil');

		// The good Imp's token is placed: only the evil Imp's is left, and the placed one keeps
		// its owner.
		run({ type: 'AddReminder', seatId: g.seating[4], reminder: { ...dead, ownerSeatId: good } });
		expect(g.seats[g.seating[4]].reminders[0].ownerSeatId).toBe(good);
		expect(bankOwners(g, characters, dead, left())).toEqual([{ ownerSeatId: evil, count: 1 }]);
	});
	it('belongs to no one with the character on one seat, and drops an unknown owner', () => {
		let g = game();
		const poisoned = { characterId: 'poisoner', label: 'Poisoned' } as const;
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
		const poisoned = { characterId: 'poisoner', label: 'Poisoned' as ReminderLabel };
		expect(copiedLook(poisoned)).toEqual({ note: 'Poisoned', like: poisoned });
		// A copy of a copy keeps the character reminder it stands for.
		const copy = { characterId: GENERIC_REMINDER_ID, label: '' as ReminderLabel, like: poisoned };
		expect(copiedLook(copy)).toMatchObject({ like: poisoned });
		expect(handReminder(copy)).toEqual(poisoned);
		expect(handReminder(poisoned)).toBe(poisoned);
	});
});

describe('stepTokenCharacter (M50)', () => {
	const data = committedGameData();
	const characters = characterLookup(data, toScript(editionScript('tb', data)!));
	it("places the borrowed character's tokens on a gained step, the holder's otherwise", () => {
		const chef = characters.get('chef')!;
		const step = { character: chef, gained: { characterId: 'monk' } } as Parameters<
			typeof stepTokenCharacter
		>[0];
		expect(stepTokenCharacter(step, characters)?.id).toBe('monk');
		expect(stepFocusOf(step, 'other', characters)?.characterId).toBe('monk');
		expect(stepTokenCharacter({ character: chef }, characters)?.id).toBe('chef');
	});
});

describe('a placed ∞ copy that still looks like its token', () => {
	// Trevor (2026-11-10, option B): deleting a token can take its copies off the seats too.
	const token = { note: 'Claims Chef', symbol: 'ph:star', symbolColour: 'blue' as const };
	it('matches words, symbol, colour and fill', () => {
		expect(looksLike({ ...token }, token)).toBe(true);
		expect(looksLike({ ...token, symbolFill: undefined }, token)).toBe(true);
	});
	it('leaves a copy changed since it was placed', () => {
		expect(looksLike({ ...token, note: 'Claims Empath' }, token)).toBe(false);
		expect(looksLike({ ...token, symbolColour: 'red' }, token)).toBe(false);
		expect(looksLike({ ...token, symbolFill: true }, token)).toBe(false);
		expect(looksLike({}, token)).toBe(false);
	});
});

// https://wiki.bloodontheclocktower.com/Barista
describe('a player who acts twice has a second set of tokens', () => {
	// Wiki: "A player marked ACTS TWICE acts twice at the appropriate time. (If the ability is
	// optional, they may use it twice. If it is mandatory, they must use it twice.) Use the
	// Barista's ? reminders if needed, to substitute for the character's own reminders."
	const all = committedCharacters();
	const placing = [...all.values()].filter(
		(c) =>
			c.edition &&
			c.id !== 'barista' &&
			// Its numbered tokens stand for the Outsiders' abilities it has, never in the bank.
			c.id !== 'hermit' &&
			c.type !== 'fabled' &&
			c.type !== 'loric' &&
			(['first', 'other'] as const).some((night) =>
				// Its own tokens: the Hermit's step places those of the Outsiders it has.
				stepReminders(c.id, night, c).labels.some((l) =>
					[...c.reminders, ...c.remindersGlobal].includes(l)
				)
			)
	);

	it('covers every official character whose night step places its tokens', () => {
		expect(placing.map((c) => c.id)).toContain('cerenovus');
		expect(placing.length).toBeGreaterThan(50);
	});

	it.each(placing.map((c) => [c.id, c] as const))('%s', (id, c) => {
		const cast = [id, 'barista', ...['chef', 'empath', 'monk'].filter((x) => x !== id)];
		const s = scenario(cast);
		const twice = s.reminder(id, 'barista', 'Acts Twice');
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
		const s = scenario(['cerenovus', 'barista', 'chef', 'empath', 'monk']);
		const key = reminderKey({ characterId: 'cerenovus', label: 'Mad' });
		const twice = s.reminder('cerenovus', 'barista', 'Acts Twice');
		expect(reminderCopies(twice.game, twice.characters).get(key)).toBe(2);
		expect(reminderCopies(twice.newDay().dusk().game, s.characters).get(key)).toBe(1);
	});

	it('keeps a second token that is already on the board', () => {
		const s = scenario(['cerenovus', 'barista', 'chef', 'empath', 'monk'])
			.reminder('cerenovus', 'barista', 'Acts Twice')
			.reminder('chef', 'cerenovus', 'Mad')
			.reminder('empath', 'cerenovus', 'Mad')
			.newDay()
			.dusk();
		const key = reminderKey({ characterId: 'cerenovus', label: 'Mad' });
		expect(reminderCopies(s.game, s.characters).get(key)).toBe(2);
	});

	it('is not given to a player whose Barista is poisoned', () => {
		const s = scenario(['cerenovus', 'barista', 'chef', 'empath', 'poisoner'])
			.reminder('cerenovus', 'barista', 'Acts Twice')
			.poisoned('barista');
		const key = reminderKey({ characterId: 'cerenovus', label: 'Mad' });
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
		const loaded = loadScript([{ id: '_meta', name: 'Lane' }, entry, 'chef', 'imp'], data);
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
