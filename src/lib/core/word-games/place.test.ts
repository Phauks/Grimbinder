/**
 * What the rounds of a secret word game of places do that no tests file can ask: the clock, a
 * fresh place each round, and what is saved. The rules themselves are in each game's own tests
 * file (`data/ruleset/spyfall.tests.json`).
 */
import { placeRules } from '#lib/core/testing/games/game-files.test-support.ts';
import { describe, expect, it } from 'vitest';
import type { PlaceRules } from './place-rules.ts';
import {
	allSeen,
	canAccuse,
	canAsk,
	accusationVote,
	answered,
	nextPlace,
	placeCard,
	placeProblem,
	readPlaceGame,
	startClock,
	startPlaces,
	stopClock,
	timeUp
} from './place.ts';
import { clockLeft } from './table.ts';

const PLAYERS = ['Alex', 'Bea', 'Cal', 'Dee'];
const SPYFALL = placeRules();
const first = () => 0;
const game = (rules: PlaceRules = SPYFALL, players = PLAYERS) =>
	startPlaces(rules, { players, seconds: 480 }, first);

/** The game as someone else's file, with these parts changed. */
const own = (changes: Partial<PlaceRules>): PlaceRules => ({ ...SPYFALL, id: 'ours', ...changes });

describe('a secret word game of places', () => {
	it('runs the clock only while started', () => {
		const running = startClock(game(), 1000);
		expect(clockLeft(running.round.clock, 61_000)).toBe(7 * 60_000);
		expect(clockLeft(stopClock(running, 61_000).round.clock, 999_999)).toBe(7 * 60_000);
	});

	it('gives each a role of their own, and goes round again at a table with more players', () => {
		const roles = (players: string[]) =>
			game(SPYFALL, players).round.roles.filter((role) => role !== null);
		expect(new Set(roles(PLAYERS)).size).toBe(3);
		const twelve = roles(Array.from({ length: 12 }, (_, i) => `P${i}`));
		expect(twelve).toHaveLength(11);
		expect(new Set(twelve).size).toBe(7);
	});

	it('goes to every place before any again', () => {
		let now = game();
		const seen = new Set([now.round.place]);
		for (let round = 1; round < SPYFALL.places.length; round++) {
			now = nextPlace(now, first);
			seen.add(now.round.place);
		}
		expect(seen.size).toBe(SPYFALL.places.length);
		expect(nextPlace(now, first).used).toHaveLength(1);
	});

	it('plays by what its file says of asking back, accusing and time running out', () => {
		const loose = own({
			questions: { seconds: 480, straightBack: true },
			accusations: { each: 2 }
		});
		let now = answered(allSeen(game(loose)), 1);
		expect(canAsk(now)).toEqual([0, 2, 3]);
		now = accusationVote(now, 3, 1, false);
		expect(canAccuse(now)).toEqual([0, 1, 2, 3]);
		expect(canAccuse(accusationVote(now, 3, 1, false))).toEqual([0, 1, 2]);
		expect(timeUp(now).round).toMatchObject({ phase: 'done', outcome: 'escaped' });
	});

	it('shows the place alone where it has no roles', () => {
		const bare = game(own({ places: [{ name: 'Harbour' }, { name: 'Attic' }] }));
		const inside = bare.round.odd === 0 ? 1 : 0;
		expect(placeCard(bare, inside)).toEqual({ odd: false, place: 'Harbour' });
	});

	it('needs a table the file seats, each with their own name, and some time', () => {
		const problem = (players: string[], seconds = 480) =>
			placeProblem(SPYFALL, { players, seconds });
		expect(problem(['A', 'B'])).toBe('players');
		expect(problem(['A', 'B', 'a'])).toBe('names');
		expect(problem(PLAYERS, 0)).toBe('clock');
		expect(problem(PLAYERS, 45)).toBeUndefined();
	});

	it('reads back a saved game, and none of another game or format', () => {
		const read = (value: unknown, id = 'out-of-place') =>
			readPlaceGame(JSON.parse(JSON.stringify(value)), id);
		expect(read(game())).toEqual(game());
		expect(read(game(), 'ours')).toBeUndefined();
		expect(read({ ...game(), format: 2 })).toBeUndefined();
		// One from someone's own file keeps the file with it.
		const ours = game(own({}));
		expect(read(ours, 'ours')).toEqual(ours);
		expect(read({ ...ours, rules: undefined }, 'ours')).toBeUndefined();
	});
});
