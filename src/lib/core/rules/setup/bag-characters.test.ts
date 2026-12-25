import { describe, expect, it } from 'vitest';
import type { Script } from '#lib/core/data/types.ts';
import { testGameData } from '#lib/core/testing/game-data.ts';
import { scenario } from '#lib/core/testing/scenario.ts';
import {
	bagRoleOf,
	canDuplicate,
	isNotDealt,
	isReplacedAfterDraw,
	notDealtInPlay,
	replacementReminder,
	scriptWithBagRole,
	withBagRole
} from './bag-characters.ts';

const data = testGameData();
const get = (id: string) => data.byId.get(id)!;
const none: never[] = [];

describe('canDuplicate', () => {
	// Tumbleweed: up to two extra Village Idiots.
	it('the Tumbleweed can always have copies', () => {
		expect(canDuplicate(get('tumbleweed'), none)).toBe(true);
	});

	// The Posse: most players are The Posse.
	it('The Posse can always have copies', () => {
		expect(canDuplicate(get('theposse'), none)).toBe(true);
	});

	it('other characters cannot, without a rule that allows it', () => {
		for (const id of ['cardcounter', 'folkhero', 'apothecary', 'outlaw', 'stampede']) {
			expect(canDuplicate(get(id), [get('cardcounter'), get('outlaw')])).toBe(false);
		}
	});

	// Double Booking: duplicate good characters. TPI's data also
	// marks evil ones; the Double Booking's rules block keeps them out (M22).
	it('with the Double Booking, good characters can repeat but evil ones cannot', () => {
		const doublebooking = [get('doublebooking')];
		expect(canDuplicate(get('cardcounter'), doublebooking)).toBe(true);
		expect(canDuplicate(get('folkhero'), doublebooking)).toBe(true);
		expect(canDuplicate(get('outlaw'), doublebooking)).toBe(false);
	});

	// Sceptic: the Storyteller can break the rules.
	it('with the Sceptic, any character can repeat', () => {
		const sceptic = [get('sceptic')];
		expect(canDuplicate(get('cardcounter'), sceptic)).toBe(true);
		expect(canDuplicate(get('outlaw'), sceptic)).toBe(true);
	});

	it('only the data decides: every bag-duplicate character', () => {
		const ids = data.characters.filter((c) => canDuplicate(c, none)).map((c) => c.id);
		expect(ids.sort()).toEqual(['theposse', 'tumbleweed']);
	});
});

// Baby in the Basket
it('isNotDealt: only Baby in the Basket among official characters', () => {
	expect(data.characters.filter(isNotDealt).map((c) => c.id)).toEqual(['babyinthebasket']);
});

describe('bag roles a Storyteller sets on homebrew characters', () => {
	// A made-up Outsider that thinks it is another character, with a script that leaves out
	// TPI's `special` data (backlog L25).
	const imposter = {
		...get('folkhero'),
		id: 'imposter',
		name: 'Imposter',
		special: [],
		remindersGlobal: ['Is Imposter']
	};

	it('reads the official characters as TPI marks them', () => {
		expect(bagRoleOf(get('cardcounter'))).toBe('dealt');
		expect(bagRoleOf(get('impostor'))).toBe('replaces');
		expect(bagRoleOf(get('babyinthebasket'))).toBe('not-dealt');
	});

	it('a replacing character is marked with its own "Is …" reminder, "The" or not', () => {
		const set = withBagRole(imposter, 'replaces');
		expect(bagRoleOf(set)).toBe('replaces');
		expect(isReplacedAfterDraw(set)).toBe(true);
		expect(replacementReminder(set)).toEqual({ characterId: 'imposter', label: 'Is Imposter' });
	});

	it('one with no "Is …" reminder gets one', () => {
		const set = withBagRole({ ...imposter, remindersGlobal: [] }, 'replaces');
		expect(set.remindersGlobal).toEqual(['Is The Imposter']);
	});

	it('changing back keeps its other special data', () => {
		const pointing = { type: 'ability', name: 'pointing' } as const;
		const set = withBagRole({ ...imposter, special: [pointing] }, 'not-dealt');
		expect(isNotDealt(set)).toBe(true);
		expect(withBagRole(set, 'dealt').special).toEqual([pointing]);
	});

	it('changes only that character on the script', () => {
		const script = {
			entries: [
				{ kind: 'official' as const, id: 'cardcounter' },
				{ kind: 'custom' as const, character: imposter }
			]
		};
		const changed = scriptWithBagRole(script, 'imposter', 'replaces');
		expect(changed.entries[0]).toEqual(script.entries[0]);
		const entry = changed.entries[1];
		expect(entry?.kind === 'custom' && bagRoleOf(entry.character)).toBe('replaces');
	});
});

// Baby in the Basket: never dealt, so no seat holds it, and a
// Minion babysits it; the night still wakes the Minions for it.
describe('notDealtInPlay', () => {
	const script = (ids: string[]): Script => ({
		meta: { name: 'Not dealt' },
		entries: ids.map((id) => ({ kind: 'official' as const, id }))
	});
	const cast = ['apothecary', 'blacklace', 'cardcounter', 'pianoplayer', 'deputy'];
	const of = (seated: string[], ids: string[]) => {
		const s = scenario(seated, { script: script(ids) });
		return { s, inPlay: notDealtInPlay(s.game, s.characters) };
	};

	it('finds it in play when no seated player is a Demon', () => {
		expect(of(cast, [...cast, 'babyinthebasket', 'outlaw']).inPlay).toEqual(['babyinthebasket']);
	});

	it('not when a seated player is a Demon, unless a player carries its token', () => {
		const { s, inPlay } = of([...cast, 'outlaw'], [...cast, 'babyinthebasket', 'outlaw']);
		expect(inPlay).toEqual([]);
		const carried = s.reminder('blacklace', 'babyinthebasket', 'Is The Beast');
		expect(notDealtInPlay(carried.game, carried.characters)).toEqual(['babyinthebasket']);
	});

	it('not when a seated character’s own setup change leaves out the Demon (the Rainmaker)', () => {
		const seated = ['rainmaker', 'blacklace', 'cardcounter', 'pianoplayer', 'deputy'];
		expect(of(seated, [...seated, 'babyinthebasket']).inPlay).toEqual([]);
	});

	it('not before any player has a character, nor when it is off the script', () => {
		expect(of([], [...cast, 'babyinthebasket']).inPlay).toEqual([]);
		expect(of(cast, cast).inPlay).toEqual([]);
	});
});
