/**
 * Whether an ability works, registration and protection. Each scenario paraphrases a wiki
 * page:
 * - Glossary (drunk, poisoned, no ability, dead)
 * - Drunk, /Apothecary, /Banjo Player, /Hexer
 * - Temperance Speaker
 * - Loner, /Peeping Tom, /Coyote
 * - Riverboat Captain, /Tea_Lady, /Deputy, /Sheriff
 */
import { testGameCharacters } from '#lib/core/testing/game-data.ts';
import { describe, expect, it } from 'vitest';
import type { Command } from '#lib/core/engine/index.ts';
import {
	castGame,
	type CastGame,
	newGame,
	run,
	testCharacters as characters,
	testContext
} from '#lib/core/model/fixtures.test-support.ts';
import { parseCharacter } from '#lib/core/data/parse.ts';
import { Issues } from '#lib/core/data/validate.ts';
import { rulesOf } from '#lib/core/data/rules-of.ts';
import { isSeatable } from '#lib/core/data/index.ts';
import { scenario } from '#lib/core/testing/scenario.ts';
import { abilityState, impairmentOfLabel } from './ability.ts';
import { registrations, registrationWorlds } from './registration.ts';
import { executionSavers, firstDeathSaver, killRedirect, protection } from './protection.ts';

const add =
	(i: number, characterId: string, label: string) =>
	(s: string[]): Command => ({
		type: 'AddReminder',
		seatId: s[i],
		reminder: { characterId, label }
	});

describe('abilityState', () => {
	it('works for a sober, healthy, living player', () => {
		const { game: g, seats } = castGame(['cardcounter', 'outlaw', 'apothecary']);
		expect(abilityState(g, seats[0], characters)).toMatchObject({
			works: true,
			dead: false,
			impairments: []
		});
	});

	it('names the poisoner as the source of a Poisoned token', () => {
		const { game: g, seats } = castGame(
			['cardcounter', 'outlaw', 'apothecary'],
			add(0, 'apothecary', 'Poisoned')
		);
		expect(abilityState(g, seats[0], characters)).toMatchObject({
			works: false,
			impairments: [{ reason: 'poisoned', source: { characterId: 'apothecary', seatId: seats[2] } }]
		});
	});

	it('treats the Drunk as drunk, with or without the token', () => {
		const { game: g, seats } = castGame(
			['cardcounter', 'outlaw'],
			add(0, 'impostor', 'Is The Impostor')
		);
		expect(abilityState(g, seats[0], characters)).toMatchObject({
			characterId: 'impostor',
			works: false,
			impairments: [{ reason: 'drunk', source: { characterId: 'impostor', seatId: seats[0] } }]
		});
	});

	it('lists every reason, no ability first, then poisoned, then drunk', () => {
		const { game: g, seats } = castGame(
			['cardcounter', 'outlaw', 'apothecary', 'riverboatcaptain'],
			add(0, 'riverboatcaptain', 'Drunk'),
			add(0, 'apothecary', 'Poisoned')
		);
		expect(abilityState(g, seats[0], characters).impairments.map((i) => i.reason)).toEqual([
			'poisoned',
			'drunk'
		]);
	});

	it('dead players have no ability, unless it works even if dead (the Loner)', () => {
		const { game: g, seats } = castGame(
			['cardcounter', 'loner', 'outlaw'],
			(s) => ({ type: 'SetDead', seatId: s[0], dead: true }),
			(s) => ({ type: 'SetDead', seatId: s[1], dead: true })
		);
		expect(abilityState(g, seats[0], characters)).toMatchObject({ works: false, dead: true });
		expect(abilityState(g, seats[1], characters)).toMatchObject({ works: true, dead: false });
	});

	it('the Banjo Player makes every other non-Traveller drunk, not the Banjo Player', () => {
		const { game: g, seats } = castGame(
			['banjoplayer', 'cardcounter', 'outlaw', 'deputy'],
			add(0, 'banjoplayer', 'Everyone Is Drunk'),
			(s) => ({
				type: 'AssignCharacter',
				seatId: s[3],
				characterId: 'panhandler',
				alignment: 'good'
			})
		);
		expect(abilityState(g, seats[0], characters).works).toBe(true);
		expect(abilityState(g, seats[1], characters).impairments).toMatchObject([
			{ reason: 'drunk', source: { characterId: 'banjoplayer', seatId: seats[0] } }
		]);
		expect(abilityState(g, seats[3], characters).works).toBe(true);
	});

	it('the Hexer has no ability once just 3 players live', () => {
		const { game: g, seats } = castGame(['hexer', 'cardcounter', 'outlaw', 'deputy'], (s) => ({
			type: 'SetDead',
			seatId: s[3],
			dead: true
		}));
		expect(abilityState(g, seats[0], characters).impairments).toMatchObject([
			{ reason: 'no-ability', source: { characterId: 'hexer' } }
		]);
	});
});

describe('Temperance Speaker', () => {
	const cast = [
		'temperancespeaker',
		'stagemanager',
		'plaguerider',
		'traindispatcher',
		'apothecary'
	];

	it('a chosen Minion has no ability while the Temperance Speaker lives', () => {
		const { game: g, seats } = castGame(cast, add(1, 'temperancespeaker', 'No Ability'));
		expect(abilityState(g, seats[1], characters)).toMatchObject({
			works: false,
			impairments: [
				{ reason: 'no-ability', source: { characterId: 'temperancespeaker', seatId: seats[0] } }
			]
		});
	});

	it('choosing a non-Minion (the Train Dispatcher) does nothing', () => {
		const { game: g, seats } = castGame(cast, add(3, 'temperancespeaker', 'No Ability'));
		expect(abilityState(g, seats[3], characters).works).toBe(true);
	});

	it('the Minion gets its ability back while the Temperance Speaker is poisoned, or once dead', () => {
		const poisoned = castGame(
			cast,
			add(1, 'temperancespeaker', 'No Ability'),
			add(0, 'apothecary', 'Poisoned')
		);
		expect(abilityState(poisoned.game, poisoned.seats[1], characters).works).toBe(true);
		const dead = castGame(cast, add(1, 'temperancespeaker', 'No Ability'), (s) => ({
			type: 'SetDead',
			seatId: s[0],
			dead: true
		}));
		expect(abilityState(dead.game, dead.seats[1], characters).works).toBe(true);
	});
});

describe('registrations', () => {
	// The Posse: "you might register as a Minion too".
	it('The Posse may register as a Minion as well as a Demon', () => {
		const { game: g, seats } = castGame(['cardcounter', 'theposse', 'theposse']);
		expect(registrations(g, characters)).toEqual([
			expect.objectContaining({ seatId: seats[1], types: ['demon', 'minion'] }),
			expect.objectContaining({ seatId: seats[2], types: ['demon', 'minion'] })
		]);
	});

	it('the Loner may register as evil and as a Minion or Demon', () => {
		const { game: g, seats } = castGame(['cardcounter', 'loner', 'outlaw', 'peepingtom']);
		expect(registrations(g, characters)).toEqual([
			expect.objectContaining({
				seatId: seats[1],
				alignments: ['good', 'evil'],
				types: ['outsider', 'minion', 'demon']
			}),
			expect.objectContaining({
				seatId: seats[3],
				alignments: ['evil', 'good'],
				types: ['minion', 'townsfolk', 'outsider']
			})
		]);
		// 2 x 3 for each of them, the true world first.
		const worlds = registrationWorlds(g, characters);
		expect(worlds).toHaveLength(36);
		expect(worlds[0].misregistered).toEqual([]);
		expect(worlds[0].alignment(seats[1])).toBe('good');
	});

	it('a poisoned Loner registers truly: no ability', () => {
		const { game: g } = castGame(
			['cardcounter', 'loner', 'outlaw', 'apothecary'],
			add(1, 'apothecary', 'Poisoned')
		);
		expect(registrations(g, characters)).toEqual([]);
	});

	it('the Faux Paw player always registers as evil while the Coyote lives', () => {
		const { game: g, seats } = castGame(
			['coyote', 'cardcounter', 'outlaw', 'apothecary'],
			add(1, 'coyote', 'Faux Paw')
		);
		expect(registrations(g, characters)).toMatchObject([
			{ seatId: seats[1], alignments: ['evil'], source: { characterId: 'coyote' } }
		]);
		expect(registrationWorlds(g, characters)[0].alignment(seats[1])).toBe('evil');
	});

	// Sworn Partners: once per game, one of the two
	// neighbours registers falsely.
	it("the Sworn Partners's pair may register as anything until Register Falsely? comes off", () => {
		const { game: g, seats } = castGame(
			['cardcounter', 'pianoplayer', 'outlaw', 'apothecary'],
			() => ({ type: 'AddRuleCharacter', characterId: 'swornpartners' }),
			add(0, 'swornpartners', 'Aligned'),
			add(1, 'swornpartners', 'Aligned'),
			add(0, 'swornpartners', 'Register Falsely?')
		);
		expect(registrations(g, characters)).toEqual([
			expect.objectContaining({
				seatId: seats[0],
				alignments: ['good', 'evil'],
				types: ['townsfolk', 'outsider', 'minion', 'demon'],
				source: expect.objectContaining({ characterId: 'swornpartners' })
			}),
			expect.objectContaining({ seatId: seats[1], alignments: ['good', 'evil'] })
		]);
		expect(registrationWorlds(g, characters)[0].misregistered).toEqual([]);
		// Used: the token comes off, and both register truly.
		const token = g.seats[seats[0]].reminders.find((r) => r.label === 'Register Falsely?');
		const used = {
			...g,
			seats: {
				...g.seats,
				[seats[0]]: {
					...g.seats[seats[0]],
					reminders: g.seats[seats[0]].reminders.filter((r) => r !== token)
				}
			}
		};
		expect(registrations(used, characters)).toEqual([]);
	});
});

describe('protection', () => {
	it('the Riverboat Captain cannot die, unless drunk or poisoned', () => {
		const sober = castGame(['riverboatcaptain', 'outlaw']);
		expect(protection(sober.game, sober.seats[0], characters, 'other')).toMatchObject({
			characterId: 'riverboatcaptain'
		});
		const drunk = castGame(['riverboatcaptain', 'outlaw'], add(0, 'riverboatcaptain', 'Drunk'));
		expect(protection(drunk.game, drunk.seats[0], characters, 'other')).toBeUndefined();
	});

	it('the Deputy and Sheriff only protect from the Demon; the Schoolteacher from anything', () => {
		const { game: g, seats } = castGame(
			['deputy', 'cardcounter', 'sheriff', 'schoolteacher', 'outlaw'],
			add(1, 'deputy', 'Safe')
		);
		expect(protection(g, seats[1], characters, 'demon')).toMatchObject({ characterId: 'deputy' });
		expect(protection(g, seats[1], characters, 'other')).toBeUndefined();
		expect(protection(g, seats[2], characters, 'other')).toBeUndefined();
		const tea = castGame(
			['cardcounter', 'schoolteacher', 'deputy', 'outlaw'],
			add(0, 'schoolteacher', 'Cannot Die')
		);
		expect(protection(tea.game, tea.seats[0], characters, 'other')).toMatchObject({
			characterId: 'schoolteacher'
		});
	});

	// Schoolteacher: only while both alive neighbours are good.
	it('the Schoolteacher protects only while both her alive neighbours are good', () => {
		const evil = castGame(
			['cardcounter', 'schoolteacher', 'outlaw', 'deputy'],
			add(0, 'schoolteacher', 'Cannot Die')
		);
		expect(protection(evil.game, evil.seats[0], characters, 'other')).toBeUndefined();
		// The evil neighbour dies: the next alive player round is her neighbour now.
		const past = castGame(
			['cardcounter', 'schoolteacher', 'outlaw', 'deputy', 'railroadtycoon'],
			add(0, 'schoolteacher', 'Cannot Die'),
			(s) => ({ type: 'SetDead', seatId: s[2], dead: true, cause: 'execution' })
		);
		expect(protection(past.game, past.seats[0], characters, 'demon')).toMatchObject({
			characterId: 'schoolteacher'
		});
	});

	// Marked for Mercy: they can only die by execution.
	it("the Marked for Mercy's good character dies only by execution", () => {
		const { game: g, seats } = castGame(
			['cardcounter', 'outlaw'],
			() => ({ type: 'AddRuleCharacter', characterId: 'markedformercy' }),
			add(0, 'markedformercy', 'Stormcaught')
		);
		expect(protection(g, seats[0], characters, 'demon')).toMatchObject({
			characterId: 'markedformercy'
		});
		expect(protection(g, seats[0], characters, 'other')).toMatchObject({
			characterId: 'markedformercy'
		});
		expect(protection(g, seats[0], characters, 'execution')).toBeUndefined();
	});

	it('a Storyteller override wins', () => {
		const { game: g, seats } = castGame(['riverboatcaptain', 'outlaw'], (s) => ({
			type: 'SetOverride',
			seatId: s[0],
			override: { field: 'canDie', value: true }
		}));
		expect(protection(g, seats[0], characters, 'other')).toBeUndefined();
	});

	// A homebrew Townsfolk that marks a player safe from the Demon, as the Deputy does: its
	// rules block alone makes its token protect.
	it('a custom character protects through its rules block', () => {
		const issues = new Issues();
		const warden = parseCharacter(
			{
				id: 'lampwarden',
				name: 'Lamp Warden',
				team: 'townsfolk',
				ability: 'Each night*, choose a player: they are safe from the Demon tonight.',
				reminders: ['Warded'],
				rules: { protects: { who: 'marked', token: 'Warded', from: 'demon' } }
			},
			'[0]',
			issues,
			{ strict: false, scriptFields: true }
		);
		expect(issues.list).toEqual([]);
		const all = new Map([...characters, [warden!.id, warden!]]);
		const { session, ctx, seats } = newGame(3, { ctx: testContext({ characters: all }) });
		const g = run(
			session,
			ctx,
			...['lampwarden', 'cardcounter', 'outlaw'].map((characterId, i): Command => ({
				type: 'AssignCharacter',
				seatId: seats[i],
				characterId
			})),
			add(1, 'lampwarden', 'Warded')(seats)
		).game;
		expect(protection(g, seats[1], all, 'demon')).toMatchObject({ characterId: 'lampwarden' });
		expect(protection(g, seats[1], all, 'other')).toBeUndefined();
		expect(protection(g, seats[1], characters, 'demon')).toBeUndefined();
	});
});

describe('executionSavers', () => {
	const ids = (g: CastGame, i: number) =>
		executionSavers(g.game, g.seats[i], characters)
			.filter(
				(s) =>
					s.source.characterId !== 'riverboatcaptain' && s.source.characterId !== 'schoolteacher'
			)
			.map((s) => [s.source.characterId, s.problem ?? 'ok']);

	it('offers the Peacemaker for a good player, warns for an evil one, never applies it unasked', () => {
		// Peacemaker: "might not die"; the Storyteller chooses.
		const g = castGame(['peacemaker', 'cardcounter', 'apothecary', 'outlaw']);
		expect(ids(g, 1)).toContainEqual(['peacemaker', 'ok']);
		expect(ids(g, 2)).toContainEqual(['peacemaker', 'not-this-player']);
		expect(protection(g.game, g.seats[1], characters, 'execution')).toBeUndefined();
	});

	it("says when the save's character is drunk or poisoned", () => {
		const g = castGame(
			['peacemaker', 'cardcounter', 'apothecary', 'outlaw'],
			add(0, 'apothecary', 'Poisoned')
		);
		expect(ids(g, 1)).toContainEqual(['peacemaker', 'impaired']);
	});

	it('offers the Crooked Judge only for the player it marked', () => {
		// Crooked Judge
		const g = castGame(
			['crookedjudge', 'cardcounter', 'surveyor', 'outlaw'],
			add(1, 'crookedjudge', 'Survives Execution')
		);
		expect(ids(g, 1)).toContainEqual(['crookedjudge', 'ok']);
		expect(ids(g, 2)).toContainEqual(['crookedjudge', 'not-this-player']);
		expect(protection(g.game, g.seats[1], characters, 'execution')).toMatchObject({
			characterId: 'crookedjudge'
		});
	});

	it('offers the Mad Dog and Blood Brother for themselves only; the Land Boss applies unasked', () => {
		// Mad Dog (roshambo), /Blood Brother (lives while the
		// host does), /Land Boss (cannot die during the day).
		const g = castGame(
			['maddog', 'bloodbrother', 'landboss', 'cardcounter'],
			add(3, 'bloodbrother', 'Poisoned')
		);
		expect(ids(g, 0)).toContainEqual(['maddog', 'ok']);
		expect(ids(g, 1)).toContainEqual(['bloodbrother', 'ok']);
		// The Blood Brother's own protection applies unasked while its host lives (M15h), and not
		// before it has a host.
		expect(protection(g.game, g.seats[1], characters, 'execution')).toMatchObject({
			characterId: 'bloodbrother'
		});
		const hostless = castGame(['maddog', 'bloodbrother', 'landboss', 'cardcounter']);
		expect(ids(hostless, 1)).toContainEqual(['bloodbrother', 'not-this-player']);
		expect(ids(g, 3)).toEqual(
			expect.arrayContaining([
				['maddog', 'not-this-player'],
				['bloodbrother', 'not-this-player']
			])
		);
		expect(protection(g.game, g.seats[0], characters, 'execution')).toBeUndefined();
		expect(protection(g.game, g.seats[2], characters, 'execution')).toMatchObject({
			characterId: 'landboss'
		});
		// Not the Land Boss's protection at night.
		expect(protection(g.game, g.seats[2], characters, 'demon')).toBeUndefined();
		expect(protection(g.game, g.seats[2], characters, 'other')).toBeUndefined();
		// Any other death by day, a Gunfighter's shot or a Hexer's curse.
		expect(protection(g.game, g.seats[2], characters, 'day')).toMatchObject({
			characterId: 'landboss'
		});
		expect(protection(g.game, g.seats[3], characters, 'day')).toBeUndefined();
	});

	it('a protection that lasts only the night stops no death by day', () => {
		// Landlady: "can't die tonight".
		const g = castGame(['landlady', 'cardcounter', 'outlaw'], add(1, 'landlady', 'Safe'));
		expect(protection(g.game, g.seats[1], characters, 'other')).toMatchObject({
			characterId: 'landlady'
		});
		expect(protection(g.game, g.seats[1], characters, 'day')).toBeUndefined();
	});

	it('never offers a protection that lasts only the night', () => {
		// Landlady: "can't die tonight".
		const g = castGame(['landlady', 'deputy', 'sheriff', 'outlaw']);
		expect(ids(g, 0)).toEqual([]);
	});
});

describe('custom characters', () => {
	function custom(raw: Record<string, unknown>) {
		const issues = new Issues();
		const character = parseCharacter(raw, '[0]', issues, { strict: false, scriptFields: true });
		expect(issues.list).toEqual([]);
		const all = new Map([...characters, [character!.id, character!]]);
		const created = newGame(2, { ctx: testContext({ characters: all }) });
		const { ctx, seats } = created;
		const session = run(
			created.session,
			ctx,
			...[character!.id, 'outlaw'].map((characterId, i): Command => ({
				type: 'AssignCharacter',
				seatId: seats[i],
				characterId
			}))
		);
		return { g: session.game, seats, all, ctx, session };
	}

	// A homebrew Townsfolk whose kill, by anyone, may land elsewhere, as the Saloon Owner's may
	// (Saloon Owner).
	it('can move a kill elsewhere through its rules block', () => {
		const { g, seats, all } = custom({
			id: 'decoy',
			name: 'Decoy',
			team: 'townsfolk',
			ability: 'If you die at night, another player might die instead.',
			rules: { redirectsKill: { from: 'any' } }
		});
		expect(killRedirect(g, seats[0], all, 'other')).toEqual({
			characterId: 'decoy',
			seatId: seats[0]
		});
		expect(killRedirect(g, seats[0], characters, 'demon')).toBeUndefined();
	});

	// A homebrew Outsider that survives its first death, as the Rodeo Clown does
	// (Rodeo Clown), until its own spent token is placed.
	it('can survive its first death through its rules block', () => {
		const { g, seats, all, session, ctx } = custom({
			id: 'lucky',
			name: 'Lucky',
			team: 'outsider',
			ability: 'The first time you die, you don’t.',
			reminders: ['Unlucky'],
			rules: { survivesFirstDeath: { spentToken: 'Unlucky' } }
		});
		expect(firstDeathSaver(g, seats[0], all)).toEqual({
			source: { characterId: 'lucky', seatId: seats[0] },
			spentToken: 'Unlucky'
		});
		const spent = run(session, ctx, add(0, 'lucky', 'Unlucky')(seats)).game;
		expect(firstDeathSaver(spent, seats[0], all)).toBeUndefined();
	});

	// A homebrew Outsider that may register as evil and a Minion, as the Loner may
	// (Loner).
	it('can register as something else through its rules block', () => {
		const { g, seats, all } = custom({
			id: 'shady',
			name: 'Shady',
			team: 'outsider',
			ability: 'You might register as evil and as a Minion, even if dead.',
			rules: { registersAs: { self: { alignments: ['evil'], types: ['minion'] } } }
		});
		expect(registrations(g, all)).toMatchObject([
			{
				seatId: seats[0],
				alignments: ['good', 'evil'],
				types: ['outsider', 'minion'],
				source: { characterId: 'shady' }
			}
		]);
		expect(registrations(g, characters)).toEqual([]);
	});

	// A homebrew Outsider that is always drunk, as the Drunk is
	// (Drunk).
	it('can be impaired itself through its rules block', () => {
		const { g, seats, all } = custom({
			id: 'sotted',
			name: 'Sotted',
			team: 'outsider',
			ability: 'You are drunk.',
			rules: { impairs: { self: { reason: 'drunk' } } }
		});
		expect(abilityState(g, seats[0], all).impairments).toMatchObject([
			{ reason: 'drunk', source: { characterId: 'sotted', seatId: seats[0] } }
		]);
	});

	// A homebrew Townsfolk whose token poisons everyone else, as the Banjo Player's "Everyone Is
	// Drunk" makes them drunk.
	it('can impair every other player with a token through its rules block', () => {
		const { g, seats, all, session, ctx } = custom({
			id: 'bard',
			name: 'Bard',
			team: 'townsfolk',
			ability: 'Once per game, at night, everyone else is poisoned until dusk.',
			reminders: ['Hush'],
			rules: { impairs: { tokens: { Hush: { reason: 'poisoned', on: 'others' } } } }
		});
		expect(abilityState(g, seats[1], all).works).toBe(true);
		const hushed = run(session, ctx, add(0, 'bard', 'Hush')(seats)).game;
		expect(abilityState(hushed, seats[0], all).impairments).toEqual([]);
		expect(abilityState(hushed, seats[1], all).impairments).toMatchObject([
			{ reason: 'poisoned', source: { characterId: 'bard', seatId: seats[0] } }
		]);
	});
});

/**
 * One case per official reminder whose label says "Poisoned" or "Drunk", built from the
 * character's rules alone: on another player it impairs them while its character lives, and,
 * once that character dies, only if its rules say it lasts (an `impairs.tokens` entry without
 * `whileWorks`, such as the Heartbreaker's "from now on"). Basis:
 * Abilities (a dead or impaired character's persistent
 * effects end; its example is the dead Apothecary's Gunfighter).
 */
describe('impairing tokens end with their character unless they last', () => {
	const tokens = [...testGameCharacters().keys()].flatMap((id) => {
		const character = characters.get(id);
		if (!character || !isSeatable(character.type) || character.type === 'traveller') return [];
		return (
			[...new Set(character.reminders)]
				.filter((label) => impairmentOfLabel(label))
				.map((label) => ({
					id,
					label,
					rule: rulesOf(id, testGameCharacters())?.impairs?.tokens?.[label]
				}))
				// A token that also needs a kept ability (`whileKept`, the Bone Rancher's Poisoned)
				// has its own tests in kept-ability.test.ts.
				.filter(({ rule }) => (rule === undefined || rule.on === 'carrier') && !rule?.whileKept)
		);
	});
	const dead =
		(i: number) =>
		(s: string[]): Command => ({ type: 'SetDead', seatId: s[i], dead: true });

	it('covers the Apothecary, Black Lace, Distiller and Heartbreaker', () => {
		const ids = tokens.map((t) => t.id);
		expect(ids).toEqual(
			expect.arrayContaining(['apothecary', 'blacklace', 'distiller', 'heartbreaker'])
		);
	});

	for (const { id, label, rule } of tokens) {
		const lasts = rule !== undefined && !rule.whileWorks;
		it(`${id} "${label}": impairs while ${id} lives`, () => {
			const { game: g, seats } = castGame([id, 'pianoplayer', 'outlaw'], add(1, id, label));
			const typed = rule?.type === undefined || rule.type === 'townsfolk';
			expect(abilityState(g, seats[1], characters).works).toBe(!typed);
		});
		it(`${id} "${label}": ${lasts ? 'still impairs' : 'ends'} once ${id} is dead`, () => {
			const { game: g, seats } = castGame(
				[id, 'pianoplayer', 'outlaw'],
				add(1, id, label),
				dead(0)
			);
			const typed = rule?.type === undefined || rule.type === 'townsfolk';
			expect(abilityState(g, seats[1], characters).works).toBe(!(typed && lasts));
		});
		it(`${id} "${label}": ${lasts ? 'still impairs' : 'ends'} once nobody is ${id}`, () => {
			const s = scenario([id, 'pianoplayer', 'outlaw'])
				.reminder('pianoplayer', id, label)
				.becomes(id, 'cardcounter');
			const typed = rule?.type === undefined || rule.type === 'townsfolk';
			expect(abilityState(s.game, s.seat('pianoplayer'), s.characters).works).toBe(
				!(typed && lasts)
			);
		});
	}

	// Apothecary, Example 5: the Apothecary poisons the Saloon Owner,
	// then becomes the Outlaw; with no Apothecary left in play, the Saloon Owner is healthy again.
	it('Apothecary Example 5: the Saloon Owner is no longer poisoned once the Apothecary is the Outlaw', () => {
		const poisoned = scenario([
			'apothecary',
			'saloonowner',
			'outlaw',
			'cardcounter',
			'pianoplayer'
		]).poisoned('saloonowner');
		expect(abilityState(poisoned.game, poisoned.seat('saloonowner'), characters).works).toBe(false);
		const s = poisoned.dies('outlaw').becomes('apothecary', 'outlaw');
		expect(abilityState(s.game, s.seat('saloonowner'), s.characters)).toMatchObject({
			works: true,
			impairments: []
		});
	});

	// Jack of All Trades: a Jack of All Trades who chose a character not
	// in play has its ability, swapping tokens; their Drunk token works with no Riverboat Captain in play
	// (Riverboat Captain).
	it('keeps a token whose ability a Jack of All Trades gained', () => {
		const s = scenario(['jackofalltrades', 'cardcounter', 'outlaw', 'pianoplayer', 'deputy'])
			.becomes('jackofalltrades', 'riverboatcaptain')
			.reminder('jackofalltrades', 'jackofalltrades', 'Is The Jack of All Trades')
			.reminder('cardcounter', 'riverboatcaptain', 'Drunk');
		expect(abilityState(s.game, s.seat('cardcounter'), s.characters).works).toBe(false);
	});

	// Gunsmith: the Demon has a good ability not in play, so
	// that ability's Drunk token works with no Riverboat Captain in play.
	it('keeps a token whose ability the Gunsmith gave the Demon', () => {
		const s = scenario(['gunsmith', 'cardcounter', 'outlaw', 'pianoplayer', 'deputy'])
			.do((at) => ({
				type: 'SetHeldAbility',
				seatId: at.seat('outlaw'),
				via: 'gunsmith',
				characterId: 'riverboatcaptain'
			}))
			.reminder('cardcounter', 'riverboatcaptain', 'Drunk');
		expect(abilityState(s.game, s.seat('cardcounter'), s.characters).works).toBe(false);
	});
});

describe('Coffee Wagon and Bad Batch', () => {
	// Coffee Wagon: the chosen player is sober and healthy.
	it("clears drunkenness and poisoning under the Coffee Wagon's Sober & Healthy", () => {
		const { game: g, seats } = castGame(
			['pianoplayer', 'apothecary', 'outlaw', 'coffeewagon'],
			add(0, 'apothecary', 'Poisoned'),
			add(0, 'coffeewagon', 'Sober & Healthy')
		);
		expect(abilityState(g, seats[0], characters).works).toBe(true);
	});

	// Bad Batch: on night X all Townsfolk are poisoned until
	// dusk, while the Bad Batch lives.
	it("poisons every Townsfolk while the Bad Batch's X is out, and only while it lives", () => {
		const { game: g, seats } = castGame(
			['pianoplayer', 'hiredhand', 'badbatch', 'outlaw'],
			add(2, 'badbatch', 'X')
		);
		expect(abilityState(g, seats[0], characters).impairments[0]?.reason).toBe('poisoned');
		expect(abilityState(g, seats[1], characters).works).toBe(true);
		const { game: after } = castGame(
			['pianoplayer', 'hiredhand', 'badbatch', 'outlaw'],
			add(2, 'badbatch', 'X'),
			(s) => ({
				type: 'SetDead',
				seatId: s[2],
				dead: true
			})
		);
		expect(abilityState(after, seats[0], characters).works).toBe(true);
	});
});

describe('safe from the Demon', () => {
	// How to Run: the Deputy's and Sheriff's protection covers every harmful effect of the Demon's
	// ability, its poisoning too (Deputy, /Sheriff).
	it("keeps the Demon's poison off only while the protection works", () => {
		const safe = scenario(['deputy', 'cardcounter', 'rattlesnake', 'pianoplayer', 'apothecary'])
			.reminder('cardcounter', 'deputy', 'Safe')
			.reminder('cardcounter', 'rattlesnake', 'Poisoned');
		expect(abilityState(safe.game, safe.seat('cardcounter'), safe.characters).works).toBe(true);
		const monkPoisoned = safe.poisoned('deputy');
		expect(
			abilityState(monkPoisoned.game, monkPoisoned.seat('cardcounter'), monkPoisoned.characters)
				.impairments
		).toMatchObject([{ reason: 'poisoned', source: { characterId: 'rattlesnake' } }]);
	});

	it('leaves a Sheriff impaired by anything else impaired by the Demon too', () => {
		const s = scenario(['sheriff', 'cardcounter', 'rattlesnake', 'pianoplayer', 'apothecary'])
			.reminder('sheriff', 'rattlesnake', 'Poisoned')
			.poisoned('sheriff');
		expect(
			abilityState(s.game, s.seat('sheriff'), s.characters).impairments.map(
				(i) => i.source.characterId
			)
		).toEqual(['rattlesnake', 'apothecary']);
	});

	it("does not keep off the Demon's poison for a protection from death in general", () => {
		// Landlady: its players can't die tonight, but
		// nothing makes them safe from the Demon's other effects.
		const s = scenario(['landlady', 'cardcounter', 'rattlesnake', 'pianoplayer', 'apothecary'])
			.reminder('cardcounter', 'landlady', 'Safe')
			.reminder('cardcounter', 'rattlesnake', 'Poisoned');
		expect(abilityState(s.game, s.seat('cardcounter'), s.characters).works).toBe(false);
	});
});
