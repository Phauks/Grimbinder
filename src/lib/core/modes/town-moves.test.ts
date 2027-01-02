/** Moving players between the towns of a game (plan M246): the plan, and what it does in each. */
import { describe, expect, it } from 'vitest';
import { newGame, run, testContext } from '#lib/core/model/fixtures.test-support.ts';
import type { Game, SeatId } from '#lib/core/model/index.ts';
import { dispatch, undo } from '#lib/core/engine/index.ts';
import {
	besideAfter,
	followStep,
	leavingTown,
	makeMoves,
	plannedPlaces,
	withoutMove,
	type PlannedMove
} from './town-moves.ts';

const ids = (...names: string[]) => names as SeatId[];
const [a, b, c, x, y, z] = ids('a', 'b', 'c', 'x', 'y', 'z');
const table = (...seating: SeatId[]) => ({
	seating,
	seats: Object.fromEntries(
		seating.map((seatId) => [seatId, { seatId }])
	) as unknown as Game['seats']
});
const towns = [table(a, b, c), table(x, y, z)];
const move = (from: number, seatId: SeatId, to: number, after: SeatId): PlannedMove => ({
	from,
	seatId,
	to,
	after
});
const moves = [move(0, a, 1, x), move(0, b, 1, a), move(1, y, 0, c)];

describe('planning moves between towns', () => {
	it('shows who leaves where they sit, and who arrives where they will', () => {
		expect(plannedPlaces(towns, moves, 1)).toEqual([
			{ seatId: x, town: 1 },
			{ seatId: a, town: 0, moving: 'arriving' },
			{ seatId: b, town: 0, moving: 'arriving' },
			{ seatId: y, town: 1, moving: 'leaving' },
			{ seatId: z, town: 1 }
		]);
		expect([0, 1].map((town) => leavingTown(moves, town))).toEqual([2, 1]);
	});

	it('says who each will sit between, without those who leave', () => {
		const beside = (town: number, seatId: SeatId) =>
			besideAfter(plannedPlaces(towns, moves, town), seatId)?.map((p) => p.seatId);
		expect(beside(1, a)).toEqual([x, b]);
		expect(beside(1, b)).toEqual([a, z]);
		expect(beside(0, y)).toEqual([c, c]);
		expect(besideAfter(plannedPlaces([table(a), table(x)], [move(0, a, 1, x)], 0), a)).toBe(
			undefined
		);
	});

	it('takes a move back, and leaves the others where they were', () => {
		expect(withoutMove(moves, a)).toEqual([move(0, b, 1, x), moves[2]]);
		expect(withoutMove(moves, z)).toEqual(moves);
	});

	it('tells each town and the room their places once everyone has moved', () => {
		const { games, room } = makeMoves(towns, moves);
		expect(room).toEqual([
			{ from: 1, seatId: y, to: 0, at: 1 },
			{ from: 0, seatId: a, to: 1, at: 1 },
			{ from: 0, seatId: b, to: 1, at: 2 }
		]);
		expect(games.map(({ town, command }) => [town, command.left])).toEqual([
			[0, [a, b]],
			[1, [y]]
		]);
		expect(makeMoves(towns, [])).toEqual({ games: [], room: [] });
	});
});

describe('MoveBetweenTowns', () => {
	it('brings a player over with all that is theirs, as one change in each town', () => {
		const ctx = testContext();
		const one = newGame(['Ana', 'Ben', 'Cat'], { ctx });
		const two = newGame(['Xan', 'Yui', 'Zoe'], { ctx });
		const ana = one.seats[0];
		const session = run(
			one.session,
			ctx,
			{ type: 'AssignCharacter', seatId: ana, characterId: 'saloonowner' },
			{ type: 'AssignCharacter', seatId: one.seats[1], characterId: 'apothecary' },
			{
				type: 'AddReminder',
				seatId: ana,
				reminder: { characterId: 'apothecary', label: 'Poisoned', ownerSeatId: one.seats[1] }
			},
			{ type: 'SetSeatNote', seatId: ana, title: 'Told', text: 'Two', hidden: false },
			{ type: 'SetOverride', seatId: ana, override: { field: 'canDie', value: false } },
			{ type: 'GiveAbility', seatId: ana, ability: { text: 'Flies' } }
		);
		const was = session.game.seats[ana];
		const plan = [{ from: 0, seatId: ana, to: 1, after: two.seats[0] }];
		const { games } = makeMoves([session.game, two.session.game], plan);

		const left = run(session, ctx, games[0].command);
		expect(left.game.seating).toEqual(one.seats.slice(1));
		const came = run(two.session, ctx, games[1].command);
		expect(came.game.seating).toEqual([two.seats[0], ana, ...two.seats.slice(1)]);
		const { ownerSeatId: _owner, ...poisoned } = was.reminders[0];
		void _owner;
		expect(came.game.seats[ana]).toEqual({
			...was,
			reminders: [{ ...poisoned, reminderId: expect.any(String) }]
		});
		expect(undo(came).game).toEqual(two.session.game);
		expect(undo(left).game).toEqual(session.game);
		expect(dispatch(came, games[1].command, ctx)).toMatchObject({
			ok: false,
			error: { code: 'same-seat' }
		});
	});

	it('takes its players back from the other town, and back there, as one town’s history does', () => {
		const ctx = testContext();
		const [one, two] = [
			newGame(['Ana', 'Ben', 'Cat'], { ctx }),
			newGame(['Xan', 'Yui', 'Zoe'], { ctx })
		];
		const [ana, yui] = [one.seats[0], two.seats[1]];
		const before = [one.session, two.session];
		const { games } = makeMoves(
			before.map((s) => s.game),
			[
				{ from: 0, seatId: ana, to: 1, after: two.seats[0] },
				{ from: 1, seatId: yui, to: 0, after: one.seats[2] }
			]
		);
		const moved = before.map((s, i) => run(s, ctx, games[i].command));
		// Someone dies in the second town before the first one's Undo.
		moved[1] = run(moved[1], ctx, { type: 'SetDead', seatId: two.seats[2], dead: true });

		const back = followStep(moved, 0, undo(moved[0]).game);
		expect(back.room).toEqual([
			{ from: 1, seatId: ana, to: 0, at: 0 },
			{ from: 0, seatId: yui, to: 1, at: 1 }
		]);
		expect(back.games).toHaveLength(1);
		const second = run(moved[1], ctx, back.games[0].command);
		expect(second.game.seating).toEqual(two.seats);
		expect(second.game.seats[two.seats[2]].dead).toBe(true);

		// And on again.
		const again = followStep([undo(moved[0]), second], 0, moved[0].game);
		expect(run(second, ctx, again.games[0].command).game.seating).toEqual(moved[1].game.seating);
		// Anything else in its history is its own.
		expect(followStep(moved, 1, undo(moved[1]).game)).toEqual({ games: [], room: [] });
	});
});
