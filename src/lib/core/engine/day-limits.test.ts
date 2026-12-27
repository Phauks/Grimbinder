/**
 * The day's limits on nominations and executions are the game's (its `nominations` part,
 * Trevor 2026-12-18: a part left out does nothing). Blood on the Clocktower's file sets them
 * (day-log.test.ts checks its warnings); a game that leaves them out has none.
 */
import { describe, expect, it, vi } from 'vitest';
import { MAIN_GAME } from '#lib/core/data/ruleset/main-game.ts';
import { newGame, run, warned } from '#lib/core/model/fixtures.test-support.ts';
import { nominationsPerDay } from '#lib/core/rules/day/nominations.ts';

vi.mock('#lib/core/data/ruleset/index.ts', async (original) => {
	const actual = await original<typeof import('#lib/core/data/ruleset/index.ts')>();
	const { MAIN_GAME: botc } = await import('#lib/core/data/ruleset/main-game.ts');
	// A game that leaves its limits out, with Clocktower's other parts so the fixtures still deal.
	return { ...actual, rulesetOf: () => ({ ...botc, nominations: {} }) };
});

function setup() {
	const { session, ctx, seats } = newGame(['Ana', 'Ben', 'Cat', 'Dev', 'Eve']);
	const s = run(
		session,
		ctx,
		{ type: 'AssignCharacter', seatId: seats[0], characterId: 'outlaw' },
		{ type: 'AssignCharacter', seatId: seats[1], characterId: 'cardcounter' },
		{ type: 'AssignCharacter', seatId: seats[2], characterId: 'pianoplayer' },
		{ type: 'AssignCharacter', seatId: seats[3], characterId: 'apothecary' },
		{ type: 'AssignCharacter', seatId: seats[4], characterId: 'barkeep' }
	);
	return { session: s, ctx, seats };
}

describe('a game with no limits on the day', () => {
	it('is not Blood on the Clocktower, whose file sets every limit', () => {
		expect(MAIN_GAME.nominations).toMatchObject({
			perDay: 1,
			livingOnly: true,
			nominatedOnce: true,
			executionsPerDay: 1
		});
	});

	it('lets a player nominate again, and be nominated again, without a warning', () => {
		const { session, ctx, seats } = setup();
		const s = run(session, ctx, { type: 'Nominate', nominator: seats[0], nominee: seats[1] });
		expect(warned(s, ctx, { type: 'Nominate', nominator: seats[0], nominee: seats[1] })).toEqual(
			[]
		);
		expect(nominationsPerDay(s.game, seats[0], ctx.characters)).toBe(Infinity);
	});

	it('lets the dead nominate', () => {
		const { session, ctx, seats } = setup();
		const s = run(session, ctx, { type: 'Execute', seatId: seats[2] });
		expect(warned(s, ctx, { type: 'Nominate', nominator: seats[2], nominee: seats[1] })).toEqual(
			[]
		);
	});

	it('allows a second execution without a warning', () => {
		const { session, ctx, seats } = setup();
		const s = run(session, ctx, { type: 'Execute', seatId: seats[2] });
		expect(warned(s, ctx, { type: 'Execute', seatId: seats[1] })).toEqual([]);
	});
});
