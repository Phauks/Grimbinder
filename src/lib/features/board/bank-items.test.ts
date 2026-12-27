import { describe, expect, it } from 'vitest';
import { toScript, type Script } from '#lib/core/data/index.ts';
import { createGame, dispatch, type EngineContext } from '#lib/core/engine/index.ts';
import { characterLookup, GENERIC_REMINDER_ID } from '#lib/core/model/index.ts';
import { testGameData, testGameScript } from '#lib/core/testing/game-data.ts';
import { scenario } from '#lib/core/testing/scenario.ts';
import {
	FIXED_GENERIC_ITEMS,
	bankFace,
	bankItems,
	bankLabel,
	bankLook,
	playerBankItems,
	type BankOptions
} from './bank-items.ts';
import { extraReminders, hasUnlimitedReminders, reminderCopies, tokenRows } from './reminders.ts';

const data = testGameData();
const script = toScript(testGameScript('first-round'));
const characters = characterLookup(data, script);
let n = 0;
const ctx: EngineContext = { characters, newId: () => `id${++n}`, now: () => 0, random: () => 0 };

/** A five-player game with a Apothecary on the first seat. */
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

const options: BankOptions = {
	focus: undefined,
	focusMode: 'front',
	stack: false,
	copies: new Set(),
	bankCopies: new Map()
};

describe('bankItems', () => {
	it('lists the reminders, then the generic ∞, the # token and + New token', () => {
		const items = bankItems(game(), characters, options);
		const groups = [...new Set(items.map((i) => i.group))];
		expect(groups).toEqual(['reminders', 'generic']);
		expect(items.filter((i) => i.characterId === 'apothecary').length).toBeGreaterThan(0);
		expect(items.at(-3)).toMatchObject({ characterId: GENERIC_REMINDER_ID, key: 'generic' });
		// The # token, only for numbers (plan M35): a copy lands showing 1.
		const number = items.at(-2)!;
		expect(number).toMatchObject({ characterId: GENERIC_REMINDER_ID, number: true });
		expect(bankFace(number)).toEqual({ symbol: '#' });
		expect(bankLook(number)).toEqual({ symbol: '#1' });
		// Or the number picked in its pill while held (plan M48).
		expect(bankLook(number, 4)).toEqual({ symbol: '#4' });
		expect(items.at(-1)).toMatchObject({ key: 'new-token', makesToken: true });
	});

	it('keeps only the walked step and the ∞ tokens under "Only this character"', () => {
		const items = bankItems(game(), characters, {
			...options,
			focus: { characterId: 'barkeep', labels: ['Townsfolk'] },
			focusMode: 'only'
		});
		expect(items.every((i) => i.now || i.group === 'generic')).toBe(true);
		expect(items.some((i) => i.characterId === 'apothecary')).toBe(false);
	});
});

describe('counting runs in the bank (plan M53)', () => {
	// Trevor (2026-11-04): "should we also bundle incrementing reminder tokens together in the
	// bank?" Each run is one stacked token, the next still off the board on top.
	const levScript: Script = {
		entries: ['doomsdaytrain', 'cardcounter', 'pianoplayer', 'deputy', 'sheriff'].map((id) => ({
			kind: 'official' as const,
			id
		}))
	};
	const lev = characterLookup(data, levScript);
	const levCtx: EngineContext = { ...ctx, characters: lev };

	function withLeviathan(...labels: string[]) {
		let made = createGame({ type: 'CreateGame', script: levScript, playerCount: 5 }, levCtx);
		if (!made.ok) throw new Error();
		const seat = made.session.game.seating[0];
		made = dispatch(
			made.session,
			{ type: 'AssignCharacter', seatId: seat, characterId: 'doomsdaytrain' },
			levCtx
		);
		for (const label of labels) {
			if (!made.ok) throw new Error();
			made = dispatch(
				made.session,
				{ type: 'AddReminder', seatId: seat, reminder: { characterId: 'doomsdaytrain', label } },
				levCtx
			);
		}
		if (!made.ok) throw new Error();
		return made.session.game;
	}
	const days = (items: ReturnType<typeof bankItems>) =>
		items
			.filter((i) => i.characterId === 'doomsdaytrain' && i.label.startsWith('Day'))
			.map((i) => i.label);

	it('stacks the run as one token, the next day on top', () => {
		// Trevor (2026-11-06): "Counting reminders also refers to stacking those reminders on top
		// of each other in the bin".
		const items = bankItems(withLeviathan('Day 1'), lev, options);
		expect(days(items)).toEqual(['Day 2']);
		expect(items.find((i) => i.label === 'Day 2')?.count).toBe(4);
		const last = bankItems(withLeviathan('Day 1', 'Day 2', 'Day 3', 'Day 4'), lev, options);
		expect(last.find((i) => i.label === 'Day 5')?.count).toBe(1);
	});
});

describe("bankItems with a countdown run (the Distiller's Drunk 1, 2, 3)", () => {
	// Trevor (2026-11-19): "Distiller drunkenness does not stack?" The run stacks as one token,
	// as a counting run does, the next one on top.
	const drunk = (items: ReturnType<typeof bankItems>) =>
		items.filter((i) => i.characterId === 'distiller' && i.label.startsWith('Drunk'));

	it('stacks the run as one token, Drunk 1 on top', () => {
		const s = scenario(['distiller', 'cardcounter', 'twogundevil', 'deputy', 'apothecary']);
		const items = drunk(bankItems(s.game, s.characters, options));
		expect(items).toHaveLength(1);
		expect(items[0]).toMatchObject({ label: 'Drunk 1', count: 3 });
		expect(items[0].run).toEqual(['Drunk 1', 'Drunk 2', 'Drunk 3']);
	});

	it('puts the next one on top once Drunk 1 is on the board', () => {
		const s = scenario([
			'distiller',
			'cardcounter',
			'twogundevil',
			'deputy',
			'apothecary'
		]).reminder('twogundevil', 'distiller', 'Drunk 1');
		const items = drunk(bankItems(s.game, s.characters, options));
		expect(items).toHaveLength(1);
		expect(items[0]).toMatchObject({ label: 'Drunk 2', count: 2 });
	});
});

describe('bankItems with borrowed abilities (M50)', () => {
	it("offers a gained character's reminders, with the living while someone living has it", () => {
		const s = scenario(['jackofalltrades', 'deputy', 'cardcounter', 'hexer', 'plaguerider']);
		const dead = s.dies('deputy');
		const monkGroup = (game: typeof s.game) =>
			bankItems(game, s.characters, options).find((i) => i.characterId === 'deputy')?.group;
		expect(monkGroup(dead.game)).toBe('dead');
		const gained = dead.do((x) => ({
			type: 'GiveAbility',
			seatId: x.seat('jackofalltrades'),
			ability: { characterId: 'deputy', via: 'jackofalltrades' }
		}));
		expect(monkGroup(gained.game)).toBe('reminders');
	});

	it('offers the reminders of a character no one is, once someone has its ability', () => {
		const s = scenario(['cardcounter', 'outlaw', 'pianoplayer', 'apothecary', 'folkhero']);
		const has = (game: typeof s.game) =>
			bankItems(game, s.characters, options).some(
				(i) => i.characterId === 'deputy' && i.label === 'Safe'
			);
		expect(has(s.game)).toBe(false);
		const given = s.do((x) => ({
			type: 'GiveAbility',
			seatId: x.seat('cardcounter'),
			ability: { characterId: 'deputy' }
		}));
		expect(has(given.game)).toBe(true);
	});
});

describe('each holder has its own copies (M68)', () => {
	const owners = (
		s: { game: Parameters<typeof bankItems>[0]; characters: Parameters<typeof bankItems>[1] },
		characterId: string,
		label: string
	) =>
		bankItems(s.game, s.characters, options)
			.filter((i) => i.characterId === characterId && i.label === label)
			.map((i) => i.ownerSeatId);

	it("gives the Mountain Man its own Master beside the Hired Hand's, and never the 1, 2 and 3", () => {
		// Trevor (2026-11-06) replaced the 1, 2 and 3 with the Mountain Man's own copies.
		const hermitScript: Script = {
			entries: ['mountainman', 'hiredhand', 'outlaw', 'pianoplayer', 'deputy'].map((id) => ({
				kind: 'official' as const,
				id
			}))
		};
		const s = scenario(['mountainman', 'hiredhand', 'outlaw', 'pianoplayer', 'deputy'], {
			script: hermitScript
		});
		expect(owners(s, 'hiredhand', 'Master')).toEqual([s.seat('hiredhand'), s.seat('mountainman')]);
		expect(
			bankItems(s.game, s.characters, options).some((i) => i.characterId === 'mountainman')
		).toBe(false);
	});

	it("marks the only copy of a Gunsmith's Newlywed as the Demon's", () => {
		const s = scenario(['gunsmith', 'outlaw', 'starwitness', 'cardcounter', 'pianoplayer']).do(
			(x) => ({
				type: 'SetHeldAbility',
				seatId: x.seat('outlaw'),
				via: 'gunsmith',
				characterId: 'newlywed'
			})
		);
		expect(owners(s, 'newlywed', 'No Ability')).toEqual([s.seat('outlaw')]);
	});

	it("leaves a character's only player's copies no one's", () => {
		const s = scenario(['deputy', 'outlaw', 'cardcounter', 'pianoplayer', 'apothecary']);
		expect(owners(s, 'deputy', 'Safe')).toEqual([undefined]);
	});
});

describe("a player's tray, built as the bank is", () => {
	// Trevor (2026-11-06): "I want them to use the same components for parity". The player's
	// tray is `playerBankItems`: the bank's own counting stacks and generic stretch.
	const levScript: Script = {
		entries: ['doomsdaytrain', 'cardcounter', 'pianoplayer', 'deputy', 'barkeep'].map((id) => ({
			kind: 'official' as const,
			id
		}))
	};
	const cast = [...characterLookup(data, levScript).values()].filter((c) =>
		levScript.entries.some((e) => 'id' in e && e.id === c.id)
	);
	const token = { tokenId: 't1', note: 'Chose' };

	it('lists guesses first, the rest of the script, then the generic stretch', () => {
		const items = playerBankItems(cast, ['deputy'], [token]);
		expect([...new Set(items.map((i) => i.group))]).toEqual(['guesses', 'reminders', 'generic']);
		expect(items.filter((i) => i.group === 'guesses').map((i) => i.characterId)).toEqual([
			'deputy'
		]);
		// The ∞, the #, the phone's own ∞ token, then "+ New token", as in the bank.
		expect(items.filter((i) => i.group === 'generic').map((i) => i.key)).toEqual([
			...FIXED_GENERIC_ITEMS.map((i) => i.key),
			'token:t1',
			'new-token'
		]);
	});

	it('stacks a counting run as one token, every day of it under the first', () => {
		const items = playerBankItems(cast, [], []);
		const days = items.filter(
			(i) => i.characterId === 'doomsdaytrain' && i.label.startsWith('Day')
		);
		expect(days.map((i) => i.label)).toEqual(['Day 1']);
		expect(days[0].count).toBe(5);
		expect(days[0].run).toEqual(['Day 1', 'Day 2', 'Day 3', 'Day 4', 'Day 5']);
	});

	it("never offers the Mountain Man's stand-in 1, 2 and 3", () => {
		// Trevor (2026-11-19): "remove the mountainman tokens". The real Outsiders' tokens stand in
		// (own-reminders.ts), as in the bank.
		const mountainman = data.byId.get('mountainman')!;
		const items = playerBankItems([...cast, mountainman], [], []);
		expect(items.filter((i) => i.characterId === 'mountainman')).toEqual([]);
	});

	it('narrows to a search, without the generic stretch', () => {
		const items = playerBankItems(cast, [], [token], 'barke');
		expect(new Set(items.map((i) => i.characterId))).toEqual(new Set(['barkeep']));
	});

	it('gives a copy no label for an ∞ or # token', () => {
		expect(bankLabel({ label: 'Number' as never, number: true })).toBe('');
		expect(bankLabel({ label: 'Safe' as never })).toBe('Safe');
	});
});

// Trevor (2026-11-12): "House Brew tokens should be considered infinite. Place them in that
// area. Do not limit to 2 tokens." The House Brew's rules say `unlimitedReminders`.
describe('tokens that never run out', () => {
	function withBootlegger(placed: number) {
		const created = createGame({ type: 'CreateGame', script, playerCount: 5 }, ctx);
		if (!created.ok) throw new Error();
		let session = created.session;
		const run = (command: Parameters<typeof dispatch>[1]) => {
			const result = dispatch(session, command, ctx);
			if (!result.ok) throw new Error(result.error.code);
			session = result.session;
		};
		run({ type: 'AddRuleCharacter', characterId: 'housebrew' });
		for (let i = 0; i < placed; i++)
			run({
				type: 'AddReminder',
				seatId: session.game.seating[i],
				reminder: { characterId: 'housebrew', label: '?' as never }
			});
		return session.game;
	}

	it("keeps one of the House Brew's in the ∞ stretch, however many are placed", () => {
		for (const placed of [0, 3]) {
			const g = withBootlegger(placed);
			const items = bankItems(g, characters, options).filter((i) => i.characterId === 'housebrew');
			expect(items.map((i) => [i.label, i.group, i.count])).toEqual([['?', 'generic', 1]]);
		}
	});

	it('puts them first in the ∞ stretch, before the plain ∞', () => {
		const items = bankItems(withBootlegger(0), characters, options);
		const generic = items.filter((i) => i.group === 'generic').map((i) => i.key);
		expect(generic[0]).toBe('bank:housebrew:?');
		expect(generic[1]).toBe('generic');
	});

	// Trevor (2026-11-19): "Stranger to Myself night order shows three night tokens, when none have been
	// created yet."
	it('lists the placed copies and one row to place, not the listed count', () => {
		const bootlegger = characters.get('housebrew' as never)!;
		const rows = (placed: number) => {
			const g = withBootlegger(placed);
			return tokenRows(g, bootlegger, reminderCopies(g, characters)).map((r) => !!r.at);
		};
		expect(rows(0)).toEqual([false]);
		expect(rows(3)).toEqual([true, true, true, false]);
	});

	it('never marks a placed copy as an extra', () => {
		expect(extraReminders(withBootlegger(3), characters).size).toBe(0);
	});

	// Stranger to Myself
	// Trevor (2026-11-16): "Making amnesiac an infinite reminder token."
	it("never runs out of the Stranger to Myself's, whose ability the Storyteller makes up", () => {
		expect(hasUnlimitedReminders('strangertomyself' as never, characters)).toBe(true);
	});
});
