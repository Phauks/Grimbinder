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
} from '#lib/core/testing/official-fixtures.test-support.ts';
import { parseCharacter } from '#lib/core/data/parse.ts';
import { Issues } from '#lib/core/data/validate.ts';
import { committedGameData } from '#lib/core/testing/committed-data.ts';
import { scenario } from '#lib/core/testing/official-fixtures.test-support.ts';
import { nightStepAlerts } from './night-alerts.ts';
import { OFFICIAL_RULES } from '#lib/core/data/rules/index.ts';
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
		const data = committedGameData();
		// Night killers and on-death triggers come from the rules files.
		for (const [id, rules] of OFFICIAL_RULES)
			if (rules.kills || rules.onDeath) expect(data.byId.has(id), id).toBe(true);
	});

	it('lists every Demon that kills at night (all but the Riot and the Leviathan)', () => {
		const demons = committedGameData()
			.characters.filter((c) => c.type === 'demon')
			.map((c) => c.id)
			.filter((id) => id !== 'riot' && id !== 'leviathan');
		expect(demons.filter((id) => OFFICIAL_RULES.get(id)?.kills?.by !== 'demon')).toEqual([]);
	});
});

describe('impaired waking player (https://wiki.bloodontheclocktower.com/Glossary)', () => {
	it('reminds that a poisoned Monk has no ability tonight (https://wiki.bloodontheclocktower.com/Poisoner)', () => {
		const { game: g, seats } = castGame(
			['monk', 'poisoner', 'imp', 'chef', 'empath'],
			add(0, 'poisoner', 'Poisoned')
		);
		const alerts = nightStepAlerts(g, 'monk', characters);
		expect(short(alerts, seats)).toEqual(['impaired monk→0 (off)']);
		expect(alerts[0].impairments.map((i) => i.reason)).toEqual(['poisoned']);
	});

	it('says nothing for a healthy, non-killing step', () => {
		const { game: g } = castGame(['monk', 'poisoner', 'imp', 'chef', 'empath']);
		expect(nightStepAlerts(g, 'chef', characters)).toEqual([]);
	});
});

describe('Demon kill', () => {
	it('names the Soldier (https://wiki.bloodontheclocktower.com/Soldier) and the Monk’s Safe player (https://wiki.bloodontheclocktower.com/Monk)', () => {
		const { game: g, seats } = castGame(
			['imp', 'soldier', 'monk', 'chef', 'empath'],
			add(3, 'monk', 'Safe')
		);
		expect(short(nightStepAlerts(g, 'imp', characters), seats)).toEqual([
			'protected soldier→1',
			'protected monk→3'
		]);
	});

	it('flags a Safe token whose Monk is poisoned as not working', () => {
		const { game: g, seats } = castGame(
			['imp', 'poisoner', 'monk', 'chef', 'empath'],
			add(3, 'monk', 'Safe'),
			add(2, 'poisoner', 'Poisoned')
		);
		expect(short(nightStepAlerts(g, 'imp', characters), seats)).toEqual(['protected monk→3 (off)']);
	});

	it('warns the Mayor’s death may bounce (https://wiki.bloodontheclocktower.com/Mayor)', () => {
		const { game: g, seats } = castGame(['imp', 'mayor', 'chef', 'empath', 'monk']);
		expect(short(nightStepAlerts(g, 'imp', characters), seats)).toEqual(['may-bounce mayor→1']);
	});

	it('Monk Example 2: no bounce for a Mayor the Monk protects (https://wiki.bloodontheclocktower.com/Monk, /Mayor)', () => {
		// The Monk protects the Mayor and the Imp attacks: the Mayor is safe, nobody dies.
		const s = scenario(['imp', 'mayor', 'chef', 'empath', 'monk']).reminder(
			'mayor',
			'monk',
			'Safe'
		);
		expect(short(nightStepAlerts(s.game, 'imp', s.characters), [...s.seats])).toEqual([
			'protected monk→1'
		]);
	});

	it('reminds of the Ravenkeeper and the Sage (https://wiki.bloodontheclocktower.com/Ravenkeeper, /Sage)', () => {
		const { game: g, seats } = castGame(['imp', 'ravenkeeper', 'sage', 'chef', 'empath']);
		expect(short(nightStepAlerts(g, 'imp', characters), seats)).toEqual([
			'on-death ravenkeeper→1',
			'on-death sage→2'
		]);
	});

	it('reminds the Grandmother dies with her grandchild (https://wiki.bloodontheclocktower.com/Grandmother)', () => {
		const { game: g, seats } = castGame(
			['imp', 'grandmother', 'chef', 'empath', 'monk'],
			add(2, 'grandmother', 'Grandchild')
		);
		expect(short(nightStepAlerts(g, 'imp', characters), seats)).toEqual(['on-death grandmother→2']);
	});

	it('skips dead players', () => {
		const { game: g } = castGame(['imp', 'soldier', 'chef', 'empath', 'monk'], (s) => ({
			type: 'SetDead',
			seatId: s[1],
			dead: true,
			cause: 'demon'
		}));
		expect(nightStepAlerts(g, 'imp', characters)).toEqual([]);
	});
});

describe('other kills', () => {
	it('the Soldier and Monk protect only against the Demon (https://wiki.bloodontheclocktower.com/Godfather)', () => {
		const { game: g, seats } = castGame(
			['godfather', 'soldier', 'tealady', 'chef', 'empath'],
			add(3, 'tealady', 'Cannot Die')
		);
		expect(short(nightStepAlerts(g, 'godfather', characters), seats)).toEqual([
			'protected tealady→3'
		]);
	});

	it('the Assassin ignores protection (https://wiki.bloodontheclocktower.com/Assassin)', () => {
		const { game: g, seats } = castGame(
			['assassin', 'soldier', 'innkeeper', 'ravenkeeper', 'imp'],
			add(1, 'innkeeper', 'Safe')
		);
		expect(short(nightStepAlerts(g, 'assassin', characters), seats)).toEqual([
			'on-death ravenkeeper→3'
		]);
	});

	it('the Gambler can only kill themself, so only their own protection counts (https://wiki.bloodontheclocktower.com/Gambler)', () => {
		const { game: g, seats } = castGame(
			['gambler', 'mayor', 'innkeeper', 'imp', 'chef'],
			add(0, 'innkeeper', 'Safe'),
			add(4, 'innkeeper', 'Safe')
		);
		expect(short(nightStepAlerts(g, 'gambler', characters), seats)).toEqual([
			'protected innkeeper→0'
		]);
	});

	it('the Fool survives once, until their No Ability token (https://wiki.bloodontheclocktower.com/Fool)', () => {
		const { game: g, seats } = castGame(['gossip', 'fool', 'imp', 'chef', 'empath']);
		expect(short(nightStepAlerts(g, 'gossip', characters), seats)).toEqual([
			'survives-first-death fool→1'
		]);
		const spent = castGame(
			['gossip', 'fool', 'imp', 'chef', 'empath'],
			add(1, 'fool', 'No Ability')
		);
		expect(nightStepAlerts(spent.game, 'gossip', characters)).toEqual([]);
	});

	it('the Storyteller’s cannot-die override protects from anything', () => {
		const { game: g, seats } = castGame(['godfather', 'chef', 'imp', 'empath', 'monk'], (s) => ({
			type: 'SetOverride',
			seatId: s[1],
			override: { field: 'canDie', value: false }
		}));
		expect(short(nightStepAlerts(g, 'godfather', characters), seats)).toEqual([
			'protected override→1'
		]);
	});
});

// A homebrew Demon that kills each night, as the Imp does
// (https://wiki.bloodontheclocktower.com/Imp): its rules block alone gives its step the alerts.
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
			{ strict: false, scriptFields: true }
		);
		expect(issues.list).toEqual([]);
		const all = new Map([...characters, [crow!.id, crow!]]);
		expect(nightKiller(plainGame(), 'nightcrow', all)).toEqual({
			by: 'demon',
			targets: 'any',
			ignoresProtection: false
		});
		expect(nightKiller(plainGame(), 'nightcrow', testCharacters)).toBeUndefined();
		const { game: g, seats } = castGame(['soldier', 'chef']);
		expect(short(nightStepAlerts(g, 'nightcrow', all), seats)).toEqual(['protected soldier→0']);
	});
});

describe('Princess (https://wiki.bloodontheclocktower.com/Princess)', () => {
	it('after her day-one execution, the Demon does not kill tonight: no kill alerts', () => {
		const { game: g, seats } = castGame(
			['imp', 'soldier', 'princess'],
			add(0, 'princess', "Doesn't Kill")
		);
		expect(short(nightStepAlerts(g, 'imp', characters), seats)).toEqual(['no-kill princess→0']);
	});
});

describe('Moonchild (https://wiki.bloodontheclocktower.com/Moonchild)', () => {
	it('its kill is not the Demon’s: the Soldier is not protected, the Tea Lady’s player is', () => {
		const { game: g, seats } = castGame(
			['moonchild', 'soldier', 'chef', 'tealady', 'monk'],
			add(2, 'tealady', 'Cannot Die'),
			// The Moonchild died today; tonight its chosen good player dies.
			(s) => ({ type: 'SetDead', seatId: s[0], dead: true, cause: 'execution' })
		);
		expect(nightKiller(plainGame(), 'moonchild', testCharacters)).toEqual({
			by: 'other',
			targets: 'any',
			ignoresProtection: false
		});
		expect(short(nightStepAlerts(g, 'moonchild', characters), seats)).toEqual([
			'protected tealady→2'
		]);
	});

	it('reminds a custom character dies with the player its token marks, as the Grandmother does', () => {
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
			{ strict: false, scriptFields: true }
		);
		expect(issues.list).toEqual([]);
		const all = new Map([...characters, [aunt!.id, aunt!]]);
		const { game: g, seats } = castWith({ characters: all })(
			['imp', 'chef', 'empath'],
			add(2, 'greataunt', 'Nephew')
		);
		expect(short(nightStepAlerts(g, 'imp', all), seats)).toEqual(['on-death greataunt→2']);
	});
});
