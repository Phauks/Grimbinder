/**
 * Characters that can cause a death. Each official character's `deathCause` lives in its
 * rules block (`data/rules/<id>.json`); the tests below cite the wiki pages they encode.
 */
import { describe, expect, it } from 'vitest';
import type { Character, Script } from '#lib/core/data/types.ts';
import { characterLookup } from '#lib/core/model/characters.ts';
import { testGameData, testGameRules } from '#lib/core/testing/game-data.ts';
import {
	newGame,
	plainGame,
	testCharacters,
	inPlayRules
} from '#lib/core/model/fixtures.test-support.ts';
import { parseCharacterRules } from '#lib/core/data/character-rules.ts';
import { Issues } from '#lib/core/data/validate.ts';
import {
	deathCauseEntry,
	deathCauses,
	gameDeathCauses,
	isExecution,
	reminderDeathCause
} from './death-causes.ts';
import { type DeathKind } from '#lib/core/data/parts/death-cause.ts';

const data = testGameData();
const official: Script = { entries: [] };
const characters = characterLookup(data, official);
const kindOf = (id: string) => deathCauseEntry(plainGame(), id, testCharacters)?.kind;
/** Official characters whose ability can cause a death, by id. */
const DEATH_CAUSE_ENTRIES = Object.fromEntries(
	[...testGameRules()].flatMap(([id]) => {
		const entry = deathCauseEntry(plainGame(), id, testCharacters);
		return entry ? [[id, entry]] : [];
	})
);
/** Official characters whose ability never causes a death, and why. */
const NO_DEATH = Object.fromEntries(
	[...testGameRules()].flatMap(([id, rules]) =>
		rules.deathCause && 'none' in rules.deathCause ? [[id, rules.deathCause.none]] : []
	)
);

describe('coverage', () => {
	it('lists every official character exactly once, as a death cause or as no death', () => {
		const listed = Object.keys(DEATH_CAUSE_ENTRIES);
		const quiet = Object.keys(NO_DEATH);
		expect(listed.filter((id) => quiet.includes(id))).toEqual([]);
		const all = new Set([...listed, ...quiet]);
		expect(data.characters.filter((c) => !all.has(c.id)).map((c) => c.id)).toEqual([]);
		expect([...all].filter((id) => !data.byId.has(id))).toEqual([]);
	});
});

describe('kinds', () => {
	it.each<[string, DeathKind, string]>([
		// Kills another player.
		['gunfighter', 'kills', 'Gunfighter: the chosen Demon dies'],
		['hiredgun', 'kills', 'Hired Gun: the chosen player dies, even if protected'],
		['batteringram', 'kills', 'Battering Ram: a nominee who is not the Demon dies'],
		['rumourmonger', 'kills', 'Rumour Monger: a true statement means a player dies tonight'],
		['coyote', 'kills', 'Coyote: a chosen good player dies'],
		['quickdraw', 'kills', 'Quick Draw: a player who voted dies'],
		['duellist', 'kills', 'Duellist: the chosen good player dies, not the Duellist'],
		['latecaller', 'kills', 'Late Caller: both players might die'],
		['luckyhorseshoe', 'kills', 'Lucky Horseshoe: a punishment may be a death'],
		['defencecounsel', 'kills', 'Bigwig: the chosen player might die'],
		// Only its own death.
		['dynamiter', 'own-death', 'Dynamiter: the Dynamiter might die at any time'],
		['cardsharp', 'own-death', 'Card Sharp: a wrong guess kills the Card Sharp'],
		['trickrider', 'own-death', 'Trick Rider: a drunk or poisoned choice kills the Trick Rider'],
		['godparent', 'own-death', 'Godparent: dies when the Demon kills the grandchild'],
		// An execution or an extra one.
		['newlywed', 'execution', 'Newlywed: a Townsfolk nominator is executed'],
		['encorecaller', 'execution', 'Encore Caller: a second nomination, so a second execution'],
		['circuitjudge', 'execution', 'Circuit Judge: forces the current execution to pass'],
		['landboss', 'execution', 'Land Boss: may execute immediately'],
		// Only through an ability it has or gives.
		['jackofalltrades', 'gained-ability', 'Jack of All Trades: gains a good ability'],
		['quack', 'gained-ability', 'Quack: the Storyteller gains a Minion ability']
	])('%s: %s (%s)', (id, kind) => {
		expect(kindOf(id)).toBe(kind);
	});

	// Hexer: the cursed player dies if they nominate.
	it('the Hexer kills the nominating player', () => {
		expect(kindOf('hexer')).toBe('kills');
	});

	// Taxidermist: the Taxidermist's ability itself kills no one
	// (Trevor, 2026-10-23: "not a source of direct death"), but once it makes a Demon, other deaths
	// that night are its attacks (M32), so it kills only after changing a player into a Demon.
	it('the Taxidermist kills only once it has made a Demon', () => {
		expect(kindOf('taxidermist')).toBe('kills');
		expect(deathCauseEntry(plainGame(), 'taxidermist', testCharacters)?.afterChanging).toBe(
			'demon'
		);
	});

	// Dentist: only swaps characters.
	it('the Dentist never causes a death', () => {
		expect(kindOf('dentist')).toBeUndefined();
		expect(Object.hasOwn(NO_DEATH, 'dentist')).toBe(true);
	});

	// Silent Partner: only adds a day; any execution that
	// day is an ordinary one.
	it('the Silent Partner never causes a death', () => {
		expect(Object.hasOwn(NO_DEATH, 'silentpartner')).toBe(true);
	});

	// Saloon Owner: whoever dies instead is killed by the Demon.
	it('the Saloon Owner never causes a death', () => {
		expect(Object.hasOwn(NO_DEATH, 'saloonowner')).toBe(true);
	});

	// Marked for Mercy: it protects; it never kills.
	it('the Marked for Mercy never causes a death', () => {
		expect(Object.hasOwn(NO_DEATH, 'markedformercy')).toBe(true);
	});
});

describe('Demons', () => {
	const demons = data.characters.filter((c) => c.type === 'demon').map((c) => c.id);

	// The Doomsday Train is below; the High Noon Devil ends the game instead.
	it('every other Demon kills', () => {
		expect(demons.length).toBeGreaterThan(15);
		for (const id of demons.filter((d) => d !== 'doomsdaytrain' && d !== 'highnoondevil')) {
			expect(deathCauseEntry(plainGame(), id, testCharacters), id).toMatchObject({ kind: 'kills' });
			expect(deathCauseEntry(plainGame(), id, testCharacters)?.onlyWith, id).toBeUndefined();
		}
	});

	// Doomsday Train: it does not kill; with the Ghost Rider
	// jinx it chooses a player each night, and a chosen Ghost Rider dies.
	it('the Doomsday Train kills only with the Ghost Rider', () => {
		expect(deathCauses(plainGame(), ['doomsdaytrain', 'pianoplayer'], characters)).toEqual([]);
		expect(deathCauses(plainGame(), ['doomsdaytrain', 'ghostrider'], characters)).toEqual([
			{ characterId: 'doomsdaytrain', kind: 'kills' }
		]);
	});
});

describe('deathCauses', () => {
	it('keeps script order and drops characters that never cause a death', () => {
		expect(
			deathCauses(
				plainGame(),
				[
					'barkeep',
					'newlywed',
					'gunfighter',
					'dynamiter',
					'apothecary',
					'outlaw',
					'jackofalltrades'
				],
				characters
			)
		).toEqual([
			{ characterId: 'newlywed', kind: 'execution' },
			{ characterId: 'gunfighter', kind: 'kills' },
			{ characterId: 'dynamiter', kind: 'own-death' },
			{ characterId: 'outlaw', kind: 'kills' },
			{ characterId: 'jackofalltrades', kind: 'gained-ability' }
		]);
	});

	// Travellers and /Fabled: they can join any game,
	// so those in play are offered even when the script does not list them.
	it('adds Travellers, Fabled and Loric in play after the script, each once', () => {
		expect(
			deathCauses(plainGame(), ['outlaw', 'quickdraw'], characters, [
				'quickdraw',
				'latecaller',
				'votesnatcher',
				'streetprophet',
				'markedformercy',
				'outlaw'
			])
		).toEqual([
			{ characterId: 'outlaw', kind: 'kills' },
			{ characterId: 'quickdraw', kind: 'kills' },
			{ characterId: 'latecaller', kind: 'kills' },
			{ characterId: 'streetprophet', kind: 'kills' }
		]);
	});

	it('offers a homebrew Demon as a killer and other homebrew characters as unknown', () => {
		const brew = (id: string, type: Character['type']): Character => ({
			...(data.byId.get('outlaw') as Character),
			rules: undefined,
			game: undefined,
			id,
			name: id,
			type
		});
		const script: Script = {
			entries: [
				{ kind: 'custom', character: brew('brewdemon', 'demon') },
				{ kind: 'custom', character: brew('brewfolk', 'townsfolk') },
				{ kind: 'official', id: 'cardcounter' }
			]
		};
		expect(
			deathCauses(
				plainGame(),
				['brewdemon', 'brewfolk', 'cardcounter'],
				characterLookup(data, script)
			)
		).toEqual([
			{ characterId: 'brewdemon', kind: 'kills' },
			{ characterId: 'brewfolk', kind: 'unknown' }
		]);
	});

	// A custom character's own `deathCause` works as an official one's: the Gunfighter's kill
	// (Gunfighter), the Doomsday Train's only with the Ghost Rider
	// (Doomsday Train), the Card Counter's none.
	it('reads a custom character’s own deathCause rule', () => {
		const brew = (id: string, deathCause: unknown): Character => ({
			...(data.byId.get('cardcounter') as Character),
			id,
			name: id,
			rules: parseCharacterRules({ deathCause }, id, new Issues())
		});
		const script: Script = {
			entries: [
				{
					kind: 'custom',
					character: brew('hunter', { kind: 'kills', victim: { who: 'registers', as: 'demon' } })
				},
				{ kind: 'custom', character: brew('sleeper', { kind: 'kills', onlyWith: ['ghostrider'] }) },
				{ kind: 'custom', character: brew('cook', { none: 'info' }) }
			]
		};
		const lookup = characterLookup(data, script);
		expect(deathCauses(plainGame(), ['hunter', 'sleeper', 'cook'], lookup)).toEqual([
			{ characterId: 'hunter', kind: 'kills' }
		]);
		expect(deathCauses(plainGame(), ['hunter', 'sleeper', 'cook', 'ghostrider'], lookup)).toEqual([
			{ characterId: 'hunter', kind: 'kills' },
			{ characterId: 'sleeper', kind: 'kills' }
		]);
	});

	it('reports a malformed deathCause rule', () => {
		const issues = new Issues();
		for (const deathCause of [
			{ kind: 'maims' },
			{ kind: 'kills', victim: { who: 'registers' } },
			{ kind: 'kills', victim: { who: 'self', as: 'good' } },
			{ none: 'info', kind: 'kills' }
		]) {
			parseCharacterRules({ deathCause }, 'rules', issues);
		}
		expect(issues.list.map((i) => i.split(': ')[0])).toEqual([
			'rules.deathCause.kind',
			// A victim with `as` is a "registers" one; one without takes no `as`.
			'rules.deathCause.victim.who',
			'rules.deathCause.victim.who',
			'rules.deathCause.kind'
		]);
	});

	it('reads a game: its script, its seats and its Fabled and Loric', () => {
		const { session, seats } = newGame(3);
		const game = {
			...session.game,
			seats: {
				...session.game.seats,
				[seats[0]]: { ...session.game.seats[seats[0]], characterId: 'shakedownartist' }
			},
			rules: inPlayRules(['luckyhorseshoe'])
		};
		const ids = gameDeathCauses(game, characters).map((o) => o.characterId);
		expect(ids).toContain('gunfighter');
		expect(ids).toContain('outlaw');
		expect(ids.slice(-2)).toEqual(['shakedownartist', 'luckyhorseshoe']);
		expect(ids).not.toContain('barkeep');
	});
});

describe('the Minions that can cause a death', () => {
	// The Taxidermist only once it has made a Demon
	// (Trevor, 2026-10-23; M32). No Minion whose ability only informs or poisons is one.
	it('are exactly these', () => {
		const minions = Object.keys(DEATH_CAUSE_ENTRIES)
			.filter((id) => characters.get(id)?.type === 'minion')
			.sort();
		expect(minions).toEqual([
			'cattlerustler',
			'fingerpointer',
			'gunsmith',
			'hexer',
			'hiredgun',
			'landboss',
			'maddog',
			'powderkeg',
			'ransomnotewriter',
			'stagemanager',
			'switcheroo',
			'taxidermist',
			'wishseller'
		]);
	});
});

describe('the cause a reminder gives a death', () => {
	// Body Hopper: the Body Hopper kills; its "Dead" reminder
	// on a player names it as the cause.
	it("is the reminder's character when it can kill", () => {
		const game = newGame(3, {
			script: {
				entries: ['bodyhopper', 'taxidermist', 'cardcounter'].map((id) => ({
					kind: 'official',
					id
				}))
			}
		}).session.game;
		expect(reminderDeathCause(game, characters, 'bodyhopper')).toBe('bodyhopper');
	});
	// Taxidermist and /Card Counter: neither ability kills (the Taxidermist
	// only once it has made a Demon).
	it('is none for a character that never kills, or the ∞ reminder', () => {
		const game = newGame(3, {
			script: {
				entries: ['bodyhopper', 'taxidermist', 'cardcounter'].map((id) => ({
					kind: 'official',
					id
				}))
			}
		}).session.game;
		expect(reminderDeathCause(game, characters, 'taxidermist')).toBeUndefined();
		expect(reminderDeathCause(game, characters, 'cardcounter')).toBeUndefined();
		expect(reminderDeathCause(game, characters, 'generic')).toBeUndefined();
	});
});

// Newlywed: the nominator is executed, so the Newlywed's cause
// counts as an execution (the Folk Hero, Folk Hero).
describe('isExecution', () => {
	it('is an execution, plain or by an ability that executes', () => {
		expect(isExecution(plainGame(), 'execution', testCharacters)).toBe(true);
		expect(isExecution(plainGame(), 'newlywed', testCharacters)).toBe(true);
		expect(isExecution(plainGame(), 'demon', testCharacters)).toBe(false);
		expect(isExecution(plainGame(), 'exile', testCharacters)).toBe(false);
		expect(isExecution(plainGame(), 'gunfighter', testCharacters)).toBe(false);
		expect(isExecution(plainGame(), undefined, testCharacters)).toBe(false);
	});
});
