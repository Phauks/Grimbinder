import { describe, expect, it } from 'vitest';
import {
	alertWants,
	isPublicGamePagePath,
	parseGameAlert,
	publicGamePagePath,
	publicGameTtl,
	type GameAlert
} from './game-alerts.ts';

const alert = (change: Partial<GameAlert> = {}): GameAlert => ({
	games: [],
	languages: [],
	days: [],
	from: 0,
	until: 0,
	zone: 'UTC',
	...change
});
/** Wednesday, 23 December 2026. */
const at = (time: string) => Date.parse(`2026-12-23T${time}:00Z`);
const game = (time = '20:00') => ({ id: 'botc', language: 'en' as const, startsAt: at(time) });

describe('what an alert is for', () => {
	it('is every game when nothing is chosen', () => {
		expect(alertWants(alert(), game())).toBe(true);
	});

	it('goes by game and language', () => {
		expect(alertWants(alert({ games: ['botc'], languages: ['en', 'de'] }), game())).toBe(true);
		expect(alertWants(alert({ games: ['werewolf'] }), game())).toBe(false);
		expect(alertWants(alert({ languages: ['de'] }), game())).toBe(false);
	});

	it('leaves out a Room with no game yet only when it asks for some games', () => {
		const none = { ...game(), id: undefined };
		expect(alertWants(alert(), none)).toBe(true);
		expect(alertWants(alert({ games: ['botc'] }), none)).toBe(false);
	});

	it('goes by day and time, both ends counted', () => {
		const evening = alert({ days: [3], from: 19 * 60, until: 23 * 60 });
		expect(['18:59', '19:00', '23:00', '23:01'].map((t) => alertWants(evening, game(t)))).toEqual([
			false,
			true,
			true,
			false
		]);
		expect(alertWants({ ...evening, days: [4] }, game())).toBe(false);
	});

	it('reads the day and time in its own time zone', () => {
		// 20:00 UTC is 05:00 on Thursday in Tokyo.
		const tokyo = alert({ zone: 'Asia/Tokyo', days: [4], from: 4 * 60, until: 6 * 60 });
		expect(alertWants(tokyo, game())).toBe(true);
		expect(alertWants({ ...tokyo, zone: 'UTC' }, game())).toBe(false);
	});

	it('counts the hours past midnight with the day they began on', () => {
		const late = alert({ from: 22 * 60, until: 2 * 60 });
		expect(alertWants({ ...late, days: [2] }, game('01:00'))).toBe(true);
		expect(alertWants({ ...late, days: [3] }, game('01:00'))).toBe(false);
		expect(alertWants({ ...late, days: [3] }, game('23:00'))).toBe(true);
		expect(alertWants(late, game('12:00'))).toBe(false);
	});
});

describe('an alert from a device', () => {
	it('is kept tidy', () => {
		const sent = alert({ games: ['botc', 'botc'], languages: ['es', 'en'], days: [6, 0, 6] });
		expect(parseGameAlert({ ...sent, more: 1 })).toEqual(
			alert({ games: ['botc'], languages: ['en', 'es'], days: [0, 6] })
		);
	});

	it.each([
		['a language nobody lists', { languages: ['xx'] }],
		['a day past Saturday', { days: [7] }],
		['a time past midnight', { from: 1440 }],
		['a time zone there is none of', { zone: 'Moon/Base' }],
		['a game id of many words', { games: ['a b'] }]
	])('is refused with %s', (_, change) => {
		expect(parseGameAlert({ ...alert(), ...change })).toBeUndefined();
	});
});

it('a push lasts until the game starts, and opens its page', () => {
	expect(publicGameTtl(1000, 1000)).toBe(1800);
	expect(publicGameTtl(7_200_000, 0)).toBe(7200);
	expect(isPublicGamePagePath(publicGamePagePath('482913'))).toBe(true);
	expect(isPublicGamePagePath('/public-games/alerts')).toBe(false);
});
