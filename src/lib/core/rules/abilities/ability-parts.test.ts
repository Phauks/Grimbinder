/** The Character builder's standard ability parts. */
import { describe, expect, it } from 'vitest';
import type { Character, CharacterName } from '#lib/core/data/types.ts';
import { gameData } from '#lib/core/model/fixtures.test-support.ts';
import {
	abilityChoice,
	choiceRule,
	choiceText,
	readChoice,
	readAction,
	withChoice,
	withResult,
	writeAction,
	openingPhrase,
	readAbility,
	setupPartText,
	withOpening,
	withSetup,
	writeAbility,
	type Choice,
	type SetupPart
} from './ability-parts.ts';
import { modifierFromText } from '#lib/core/rules/setup/setup-modifiers.ts';

const baron = 'Cattle Baron' as CharacterName;

/** The ability's action, read from its whole text. */
const abilityAction = (ability: string, self: string) => {
	const parts = readAbility(ability, self);
	return readAction(parts.rest, !!parts.opening);
};
const cattlebaron = { id: 'cattlebaron', name: baron };
const findByName = (name: string) =>
	name.trim().toLowerCase() === 'cattle baron' ? cattlebaron : undefined;

const homebrew = (ability: string, name = 'Scholar'): Character => ({
	id: 'scholar',
	name,
	type: 'townsfolk',
	ability,
	setup: true,
	reminders: [],
	remindersGlobal: [],
	special: []
});

describe('setup parts are written as abilities write them', () => {
	const cases: [SetupPart, string][] = [
		[{ kind: 'count', type: 'outsider', from: 2 }, '+2 Outcasts'],
		[{ kind: 'count', type: 'outsider', from: 1 }, '+1 Outcast'],
		[{ kind: 'count', type: 'outsider', from: -1 }, '-1 Outcast'],
		[{ kind: 'count', type: 'outsider', from: -1, to: 1, join: 'or' }, '-1 or +1 Outcast'],
		[{ kind: 'count', type: 'outsider', from: 0, to: 1, join: 'or' }, '+0 or +1 Outcast'],
		[{ kind: 'count', type: 'outsider', from: 0, to: -1, join: 'or' }, '-0 or -1 Outcast'],
		[{ kind: 'count', type: 'minion', from: 1 }, '+1 Henchman'],
		[{ kind: 'count', type: 'townsfolk', from: 0, to: 2, join: 'to' }, '+0 to +2 Citizens'],
		[{ kind: 'any', type: 'outsider' }, '-? to +? Outcasts'],
		[{ kind: 'none', type: 'demon' }, 'No Beast'],
		[{ kind: 'copies', from: 0, to: 2 }, '+0 to +2 Scholars'],
		[{ kind: 'character', id: 'cattlebaron', name: baron }, '+the Cattle Baron'],
		[{ kind: 'text', text: '1 Townsfolk is evil' }, '1 Townsfolk is evil']
	];
	it.each(cases)('%o', (part, text) => expect(setupPartText(part, 'Scholar')).toBe(text));
});

describe('setup reads what the builder writes', () => {
	it('count changes', () => {
		const ability = writeAbility(
			{
				opening: 'You start knowing',
				rest: ' 2 good players.',
				setup: [
					{ kind: 'count', type: 'outsider', from: -1, to: 1, join: 'or' },
					{ kind: 'count', type: 'minion', from: 1 }
				]
			},
			'Scholar'
		);
		expect(ability).toBe('You start knowing 2 good players. [-1 or +1 Outcast. +1 Henchman]');
		const modifier = modifierFromText(homebrew(ability));
		expect(modifier?.ops).toEqual([
			{ kind: 'delta', type: 'outsider', values: [-1, 1] },
			{ kind: 'delta', type: 'minion', values: [1] }
		]);
		expect(modifier?.notes).toEqual([]);
	});

	it('a linked character must be in play, as the Bell Ringer needs the Cattle Baron', () => {
		const ability = withSetup(
			'If the Demon kills the Cattle Baron, you learn which player is the Demon.',
			[{ kind: 'character', id: 'cattlebaron', name: baron }],
			'Scholar'
		);
		const modifier = modifierFromText(homebrew(ability), (name) => findByName(name)?.id);
		expect(modifier?.requires).toBe('cattlebaron');
	});

	it('copies of this character', () => {
		const ability = withSetup(
			'Each night, choose a player.',
			[{ kind: 'copies', from: 0, to: 2 }],
			'Scholar'
		);
		expect(modifierFromText(homebrew(ability))?.copies).toEqual([0, 1, 2]);
	});
});

describe('reading an ability into parts', () => {
	it('finds the longest opening', () => {
		expect(openingPhrase('Each night*, choose a player: they die.')).toBe('Each night*');
		expect(openingPhrase('Your ability is odd.')).toBe('');
		expect(openingPhrase('Once per game, at night, choose a player.')).toBe(
			'Once per game, at night'
		);
	});

	it('splits the opening, the rest and the setup', () => {
		const parts = readAbility(
			'Each night, choose a player. [+the Cattle Baron. +2 Outcasts]',
			'Scholar',
			findByName
		);
		expect(parts).toEqual({
			opening: 'Each night',
			rest: ', choose a player.',
			setup: [
				{ kind: 'character', id: 'cattlebaron', name: baron },
				{ kind: 'count', type: 'outsider', from: 2 }
			]
		});
	});

	it('changing the opening keeps the rest and the setup', () => {
		expect(
			withOpening('Every night: Select 1 player. They die. [+1 Outcast]', 'Nights 2+', 'S')
		).toBe('Nights 2+: Select 1 player. They die. [+1 Outcast]');
		expect(withOpening('Every night: Select 1 player.', '', 'S')).toBe('Select 1 player.');
		expect(withOpening('Each night, choose a player. [+1 Outcast]', 'Each night*', 'S')).toBe(
			'Each night*, choose a player. [+1 Outcast]'
		);
		expect(withOpening('choose a player.', 'Once per game, at night', 'S')).toBe(
			'Once per game, at night, choose a player.'
		);
	});

	it('words the rest to match an opening the main game has', () => {
		expect(
			withOpening('Each night, choose an alive player: they are poisoned.', 'Every night', 'S')
		).toBe('Every night: Select 1 living player. They are poisoned.');
		expect(withOpening('choose a player: they learn something.', 'Nights 2+', 'S')).toBe(
			'Nights 2+: Select 1 player. They learn something.'
		);
		expect(withOpening('Each night, you learn a number.', 'Every night', 'S')).toBe(
			'Every night: Learn a number.'
		);
	});

	it('removing every setup part removes the bracket', () => {
		expect(withSetup('Each night, choose a player. [+1 Outcast]', [], 'S')).toBe(
			'Each night, choose a player.'
		);
	});

	// Every official ability with a setup bracket reads back to the same text, so opening a
	// character in the builder never rewrites what it says.
	const official = gameData.characters.filter((c) => c.ability.includes('['));
	const find = (name: string) => {
		const c = gameData.characters.find((x) => x.name.toLowerCase() === name.trim().toLowerCase());
		return c && { id: c.id, name: c.name };
	};
	it.each(official.map((c) => [c.id, c] as const))('%s keeps its text', (_, role) => {
		expect(writeAbility(readAbility(role.ability, role.name, find), role.name)).toBe(role.ability);
	});
});

describe('the action after the opening', () => {
	it('reads who is chosen and what happens', () => {
		expect(
			abilityAction('Each night*, choose a player (not yourself): they are poisoned.', 'S')
		).toEqual({
			choice: 'choose a player (not yourself)',
			result: 'they are poisoned',
			tail: '.',
			wording: 'long'
		});
		expect(abilityAction('Nights 2+: Select 1 other player. They are poisoned.', 'S')).toEqual({
			choice: 'Select 1 other player',
			result: 'They are poisoned',
			tail: '.',
			wording: 'short'
		});
		expect(abilityAction('Each night, you learn how many players are evil.', 'S')).toEqual({
			choice: '',
			result: 'you learn',
			tail: ' how many players are evil.',
			wording: 'long'
		});
	});

	const ONE: Choice = { who: 'players', count: 1, rounded: 'up', notSelf: false };

	it('changes one part and keeps the rest', () => {
		const ability = 'Every night: Select 1 player. They are drunk.';
		expect(withChoice(ability, { ...ONE, count: 2 }, 'S')).toBe(
			'Every night: Select 2 players. They are drunk.'
		);
		expect(withResult(ability, 'They are poisoned', 'S')).toBe(
			'Every night: Select 1 player. They are poisoned.'
		);
		expect(withChoice('Every night: Learn a number.', ONE, 'S')).toBe(
			'Every night: Select 1 player. Learn a number.'
		);
		expect(withChoice('Every night: Select 1 player. They die.', undefined, 'S')).toBe(
			'Every night: They die.'
		);
		expect(withResult('Every night: Select 1 player.', 'They are poisoned', 'S')).toBe(
			'Every night: Select 1 player. They are poisoned.'
		);
	});

	it('keeps the wording of an ability written the other way', () => {
		const ability = 'Each night, choose a player: they are drunk.';
		expect(withChoice(ability, { ...ONE, count: 2 }, 'S')).toBe(
			'Each night, choose 2 players: they are drunk.'
		);
		expect(withResult(ability, 'They are poisoned', 'S')).toBe(
			'Each night, choose a player: they are poisoned.'
		);
		expect(withChoice('Each night, you learn a number.', ONE, 'S')).toBe(
			'Each night, choose a player: you learn a number.'
		);
		expect(withChoice('Each night, choose a player: they die.', undefined, 'S')).toBe(
			'Each night, they die.'
		);
	});

	// Trevor, 2026-12-23: "An alive and living are the same".
	it('reads a living player as an alive one, and keeps the words', () => {
		const ability = 'Each night, choose a living player: they are drunk.';
		expect(abilityChoice(ability, 'S')).toMatchObject({ who: 'alive', count: 1 });
		expect(withResult(ability, 'They are poisoned', 'S')).toBe(
			'Each night, choose a living player: they are poisoned.'
		);
		expect(withChoice(ability, ONE, 'S')).toBe('Each night, choose a player: they are drunk.');
	});

	it('leaves an ability with none of the parts as it is', () => {
		expect(abilityAction('You start knowing 2 good players.', 'S')).toEqual({
			choice: '',
			result: '',
			tail: ' 2 good players.',
			wording: 'short'
		});
	});

	// Every official ability reads back to the same text through the action parts too.
	it.each(gameData.characters.map((c) => [c.id, c] as const))('%s keeps its text', (_, role) => {
		const parts = readAbility(role.ability, role.name);
		const hasOpening = !!parts.opening;
		const rest = writeAction(readAction(parts.rest, hasOpening), hasOpening);
		expect(writeAbility({ ...parts, rest }, role.name)).toBe(writeAbility(parts, role.name));
	});
});

// Trevor, 2026-12-23: "should allow for more than pick one or two, could be any number, or
// fractional (half rounded up)".
describe('who an ability chooses and how many', () => {
	const plain = { rounded: 'up', notSelf: false } as const;
	it.each([
		['Select 1 player', 'choose a player', { ...plain, who: 'players', count: 1 }],
		[
			'Select 1 other player',
			'choose a player (not yourself)',
			{ ...plain, who: 'players', count: 1, notSelf: true }
		],
		['Select 1 living player', 'choose an alive player', { ...plain, who: 'alive', count: 1 }],
		['Select 7 dead players', 'choose 7 dead players', { ...plain, who: 'dead', count: 7 }],
		['Select 3 characters', 'choose 3 characters', { ...plain, who: 'characters', count: 3 }],
		[
			'Select any number of players',
			'choose any number of players',
			{ ...plain, who: 'players', count: 'any' }
		],
		[
			'Select half the living players (rounded up)',
			'choose half the alive players (rounded up)',
			{ ...plain, who: 'alive', count: 'half' }
		],
		[
			'Select a third of the other players (rounded down)',
			'choose a third of the players (rounded down, not yourself)',
			{ who: 'players', count: 'third', rounded: 'down', notSelf: true }
		]
	] as const)('%s, or %s, reads and writes back the same', (short, long, choice) => {
		expect(readChoice(short)).toEqual({ ...choice, text: short });
		expect(readChoice(long)).toEqual({ ...choice, text: long });
		expect(choiceText(choice)).toBe(short);
		expect(choiceText(choice, 'long')).toBe(long);
	});

	it('reads only the choice, and nothing it can not write', () => {
		expect(readChoice('choose 2 players (different to last night)')?.text).toBe('choose 2 players');
		expect(readChoice('choose half the players')).toMatchObject({ count: 'half', rounded: 'up' });
		expect(readChoice('choose half the characters')).toBeUndefined();
		expect(readChoice('choose 0 players')).toBeUndefined();
		expect(readChoice('choose a playerless seat')).toBeUndefined();
	});

	it('gives the rule for the night step, and none for one player or characters', () => {
		expect(choiceRule({ ...plain, who: 'players', count: 1 })).toBeUndefined();
		expect(choiceRule({ ...plain, who: 'characters', count: 3 })).toBeUndefined();
		expect(choiceRule({ ...plain, who: 'alive', count: 'half' })).toEqual({
			who: 'alive',
			count: 'half'
		});
		expect(choiceRule({ who: 'players', count: 'half', rounded: 'down', notSelf: true })).toEqual({
			who: 'players',
			count: 'half',
			rounded: 'down',
			notSelf: true
		});
	});
});
