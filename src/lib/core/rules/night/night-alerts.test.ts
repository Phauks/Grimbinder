/**
 * Night step reminders of game state. Each scenario paraphrases the wiki page it cites.
 */
import { describe, expect, it } from 'vitest';
import type { Command } from '#lib/core/engine/index.ts';
import {
	castGame,
	castWith,
	plainGame,
	testCharacters,
	testCharacters as characters
} from '#lib/core/model/fixtures.test-support.ts';
import { parseCharacter } from '#lib/core/data/parse.ts';
import { Issues } from '#lib/core/data/validate.ts';
import { testGameData, testGameRules } from '#lib/core/testing/game-data.ts';
import { scenario } from '#lib/core/testing/scenario.ts';
import { nightStepAlerts } from './night-alerts.ts';
import { nightKiller } from './night-killers.ts';
import { type NightAlert } from './night-alert.ts';

const add =
	(i: number, characterId: string, label: string) =>
	(s: string[]): Command => ({
		type: 'AddReminder',
		seatId: s[i],
		reminder: { characterId, label }
	});

/** Alerts as `kind source→seat index (works?)`, easy to read in a failure. */
function short(alerts: NightAlert[], seats: string[]): string[] {
	return alerts.map((a) => {
		const source = a.source === 'override' ? 'override' : a.source.characterId;
		return `${a.kind} ${source}→${seats.indexOf(a.seatId)}${a.works ? '' : ' (off)'}`;
	});
}

describe('data', () => {
	it('names only real characters', () => {
		const data = testGameData();
		// Night killers and on-death triggers come from the rules files.
		for (const [id, rules] of testGameRules())
			if (rules.kills || rules.onDeath) expect(data.byId.has(id), id).toBe(true);
	});

	it('lists every Demon that kills at night (all but three)', () => {
		const demons = testGameData()
			.characters.filter((c) => c.type === 'demon')
			.map((c) => c.id)
			.filter((id) => !['stampede', 'doomsdaytrain', 'highnoondevil'].includes(id));
		expect(demons.filter((id) => testGameRules().get(id)?.kills?.by !== 'demon')).toEqual([]);
	});
});

describe('impaired waking player', () => {
	it('reminds that a poisoned Deputy has no ability tonight', () => {
		const { game: g, seats } = castGame(
			['deputy', 'apothecary', 'outlaw', 'cardcounter', 'pianoplayer'],
			add(0, 'apothecary', 'Poisoned')
		);
		const alerts = nightStepAlerts(g, 'deputy', characters);
		expect(short(alerts, seats)).toEqual(['impaired deputy→0 (off)']);
		expect(alerts[0].impairments.map((i) => i.reason)).toEqual(['poisoned']);
	});

	it('says nothing for a healthy, non-killing step', () => {
		const { game: g } = castGame(['deputy', 'apothecary', 'outlaw', 'cardcounter', 'pianoplayer']);
		expect(nightStepAlerts(g, 'cardcounter', characters)).toEqual([]);
	});
});

describe('Demon kill', () => {
	it('names the Sheriff and the Deputy’s Safe player', () => {
		const { game: g, seats } = castGame(
			['outlaw', 'sheriff', 'deputy', 'cardcounter', 'pianoplayer'],
			add(3, 'deputy', 'Safe')
		);
		expect(short(nightStepAlerts(g, 'outlaw', characters), seats)).toEqual([
			'protected sheriff→1',
			'protected deputy→3'
		]);
	});

	it('flags a Safe token whose Deputy is poisoned as not working', () => {
		const { game: g, seats } = castGame(
			['outlaw', 'apothecary', 'deputy', 'cardcounter', 'pianoplayer'],
			add(3, 'deputy', 'Safe'),
			add(2, 'apothecary', 'Poisoned')
		);
		expect(short(nightStepAlerts(g, 'outlaw', characters), seats)).toEqual([
			'protected deputy→3 (off)'
		]);
	});

	it('warns the Saloon Owner’s death may bounce', () => {
		const { game: g, seats } = castGame([
			'outlaw',
			'saloonowner',
			'cardcounter',
			'pianoplayer',
			'deputy'
		]);
		expect(short(nightStepAlerts(g, 'outlaw', characters), seats)).toEqual([
			'may-bounce saloonowner→1'
		]);
	});

	it('Deputy Example 2: no bounce for a Saloon Owner the Deputy protects (Deputy, /Saloon Owner)', () => {
		// The Deputy protects the Saloon Owner and the Outlaw attacks: the Saloon Owner is safe, nobody dies.
		const s = scenario(['outlaw', 'saloonowner', 'cardcounter', 'pianoplayer', 'deputy']).reminder(
			'saloonowner',
			'deputy',
			'Safe'
		);
		expect(short(nightStepAlerts(s.game, 'outlaw', s.characters), [...s.seats])).toEqual([
			'protected deputy→1'
		]);
	});

	it('reminds of the Telegraph Operator and the Retired Ranger (Telegraph Operator, /Retired Ranger)', () => {
		const { game: g, seats } = castGame([
			'outlaw',
			'telegraphoperator',
			'retiredranger',
			'cardcounter',
			'pianoplayer'
		]);
		expect(short(nightStepAlerts(g, 'outlaw', characters), seats)).toEqual([
			'on-death telegraphoperator→1',
			'on-death retiredranger→2'
		]);
	});

	it('reminds the Godparent dies with her grandchild', () => {
		const { game: g, seats } = castGame(
			['outlaw', 'godparent', 'cardcounter', 'pianoplayer', 'deputy'],
			add(2, 'godparent', 'Grandchild')
		);
		expect(short(nightStepAlerts(g, 'outlaw', characters), seats)).toEqual([
			'on-death godparent→2'
		]);
	});

	it('skips dead players', () => {
		const { game: g } = castGame(
			['outlaw', 'sheriff', 'cardcounter', 'pianoplayer', 'deputy'],
			(s) => ({
				type: 'SetDead',
				seatId: s[1],
				dead: true,
				cause: 'demon'
			})
		);
		expect(nightStepAlerts(g, 'outlaw', characters)).toEqual([]);
	});
});

describe('other kills', () => {
	it('the Sheriff and Deputy protect only against the Demon', () => {
		const { game: g, seats } = castGame(
			['cattlerustler', 'sheriff', 'schoolteacher', 'cardcounter', 'pianoplayer'],
			add(3, 'schoolteacher', 'Cannot Die')
		);
		expect(short(nightStepAlerts(g, 'cattlerustler', characters), seats)).toEqual([
			'protected schoolteacher→3'
		]);
	});

	it('the Hired Gun ignores protection', () => {
		const { game: g, seats } = castGame(
			['hiredgun', 'sheriff', 'landlady', 'telegraphoperator', 'outlaw'],
			add(1, 'landlady', 'Safe')
		);
		expect(short(nightStepAlerts(g, 'hiredgun', characters), seats)).toEqual([
			'on-death telegraphoperator→3'
		]);
	});

	it('the Card Sharp can only kill themself, so only their own protection counts', () => {
		const { game: g, seats } = castGame(
			['cardsharp', 'saloonowner', 'landlady', 'outlaw', 'cardcounter'],
			add(0, 'landlady', 'Safe'),
			add(4, 'landlady', 'Safe')
		);
		expect(short(nightStepAlerts(g, 'cardsharp', characters), seats)).toEqual([
			'protected landlady→0'
		]);
	});

	it('the Rodeo Clown survives once, until their No Ability token', () => {
		const { game: g, seats } = castGame([
			'rumourmonger',
			'rodeoclown',
			'outlaw',
			'cardcounter',
			'pianoplayer'
		]);
		expect(short(nightStepAlerts(g, 'rumourmonger', characters), seats)).toEqual([
			'survives-first-death rodeoclown→1'
		]);
		const spent = castGame(
			['rumourmonger', 'rodeoclown', 'outlaw', 'cardcounter', 'pianoplayer'],
			add(1, 'rodeoclown', 'No Ability')
		);
		expect(nightStepAlerts(spent.game, 'rumourmonger', characters)).toEqual([]);
	});

	it('the Storyteller’s cannot-die override protects from anything', () => {
		const { game: g, seats } = castGame(
			['cattlerustler', 'cardcounter', 'outlaw', 'pianoplayer', 'deputy'],
			(s) => ({
				type: 'SetOverride',
				seatId: s[1],
				override: { field: 'canDie', value: false }
			})
		);
		expect(short(nightStepAlerts(g, 'cattlerustler', characters), seats)).toEqual([
			'protected override→1'
		]);
	});
});

// A homebrew Demon that kills each night, as the Outlaw does
// (Outlaw): its rules block alone gives its step the alerts.
describe('custom characters', () => {
	it('kill at night through their rules block', () => {
		const issues = new Issues();
		const crow = parseCharacter(
			{
				id: 'nightcrow',
				name: 'Night Crow',
				team: 'demon',
				ability: 'Each night*, choose a player: they die.',
				rules: { kills: { by: 'demon' } }
			},
			'[0]',
			issues,
			{ scriptFields: true }
		);
		expect(issues.list).toEqual([]);
		const all = new Map([...characters, [crow!.id, crow!]]);
		expect(nightKiller(plainGame(), 'nightcrow', all)).toEqual({
			by: 'demon',
			targets: 'any',
			ignoresProtection: false
		});
		expect(nightKiller(plainGame(), 'nightcrow', testCharacters)).toBeUndefined();
		const { game: g, seats } = castGame(['sheriff', 'cardcounter']);
		expect(short(nightStepAlerts(g, 'nightcrow', all), seats)).toEqual(['protected sheriff→0']);
	});
});

describe("Mayor's Daughter", () => {
	it('after her day-one execution, the Demon does not kill tonight: no kill alerts', () => {
		const { game: g, seats } = castGame(
			['outlaw', 'sheriff', 'mayorsdaughter'],
			add(0, 'mayorsdaughter', "Doesn't Kill")
		);
		expect(short(nightStepAlerts(g, 'outlaw', characters), seats)).toEqual([
			'no-kill mayorsdaughter→0'
		]);
	});
});

describe('Duellist', () => {
	it('its kill is not the Demon’s: the Sheriff is not protected, the Schoolteacher’s player is', () => {
		const { game: g, seats } = castGame(
			['duellist', 'sheriff', 'cardcounter', 'schoolteacher', 'deputy'],
			add(2, 'schoolteacher', 'Cannot Die'),
			// The Duellist died today; tonight its chosen good player dies.
			(s) => ({ type: 'SetDead', seatId: s[0], dead: true, cause: 'execution' })
		);
		expect(nightKiller(plainGame(), 'duellist', testCharacters)).toEqual({
			by: 'other',
			targets: 'any',
			ignoresProtection: false
		});
		expect(short(nightStepAlerts(g, 'duellist', characters), seats)).toEqual([
			'protected schoolteacher→2'
		]);
	});

	it('reminds a custom character dies with the player its token marks, as the Godparent does', () => {
		const issues = new Issues();
		const aunt = parseCharacter(
			{
				id: 'greataunt',
				name: 'Great Aunt',
				team: 'townsfolk',
				ability: 'You start knowing a good player. If the Demon kills them, you die too.',
				reminders: ['Nephew'],
				rules: { deathCheck: { kind: 'marked-killed-by-demon', token: 'Nephew' } }
			},
			'[0]',
			issues,
			{ scriptFields: true }
		);
		expect(issues.list).toEqual([]);
		const all = new Map([...characters, [aunt!.id, aunt!]]);
		const { game: g, seats } = castWith({ characters: all })(
			['outlaw', 'cardcounter', 'pianoplayer'],
			add(2, 'greataunt', 'Nephew')
		);
		expect(short(nightStepAlerts(g, 'outlaw', all), seats)).toEqual(['on-death greataunt→2']);
	});
});
