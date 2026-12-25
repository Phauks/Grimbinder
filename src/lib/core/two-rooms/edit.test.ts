import { roomsRules } from '#lib/core/testing/games/game-files.test-support.ts';
import { describe, expect, it } from 'vitest';
import { readRoomsParts, type RoomsParts } from '#lib/core/data/ruleset/read-rooms.ts';
import { Issues } from '#lib/core/data/validate.ts';
import {
	canAddPlan,
	canAddRound,
	canAddRow,
	canChangeTeam,
	canDeal,
	canRemoveCard,
	canRemoveRound,
	deciderChoices,
	roomsDraft,
	roomsTeamUsed,
	rowFor,
	rowRange,
	withCardTeam,
	withCardText,
	withColourFrom,
	withDealt,
	withDecider,
	withHostages,
	withNewPlan,
	withNewRoomsCard,
	withNewRound,
	withNewRow,
	withoutCard,
	withoutPlan,
	withoutRound,
	withoutRow,
	withPlanFrom,
	withRoomsPlayers,
	withRoundSeconds,
	withRowFrom,
	withWins
} from './edit.ts';

const game = roomsDraft(roomsRules());
function problems(parts: RoomsParts): readonly string[] {
	const issues = new Issues();
	readRoomsParts(parts, '', issues);
	return issues.list;
}
const card = (parts: RoomsParts, id: string) => parts.types.find((type) => type.id === id);
const sends = (parts: RoomsParts, at = 0) => parts.rooms.plans[at]!.hostages;

describe('a game of two rooms being written', () => {
	it('reads a game whole', () => {
		expect(problems(game)).toEqual([]);
		expect(roomsDraft(game)).toEqual(game);
		expect(roomsDraft(undefined).rooms.plans).toEqual([]);
	});

	it('knows which teams have a card', () => {
		expect(roomsTeamUsed(game, 'grey')).toBe(true);
		expect(roomsTeamUsed(game, 'green')).toBe(false);
	});
});

describe('its rounds', () => {
	it('gain one like the last, and lose any', () => {
		const more = withNewRound(game, 0);
		expect(more.rooms.plans[0]!.seconds).toEqual([180, 120, 60, 60]);
		expect(sends(more)[2]!.each).toEqual([3, 2, 1, 1]);
		expect(problems(more)).toEqual([]);
		const fewer = withoutRound(game, 0, 0);
		expect(fewer.rooms.plans[0]!.seconds).toEqual([120, 60]);
		expect(sends(fewer)[2]!.each).toEqual([2, 1]);
		expect(problems(fewer)).toEqual([]);
	});

	it('never match another choice of rounds, which the host picks by its number', () => {
		const four = withNewRound(game, 0);
		expect(canAddRound(four, 0)).toBe(false);
		expect(canRemoveRound(four, 1)).toBe(false);
		expect(withNewRound(four, 0)).toBe(four);
		expect(withoutRound(four, 1, 0)).toBe(four);
	});

	it('last as long as set', () => {
		const slow = withRoundSeconds(game, 1, 2, 95);
		expect(slow.rooms.plans[1]!.seconds).toEqual([300, 240, 95, 120, 60]);
	});

	it('come in another number, for the host to choose', () => {
		const three = withNewPlan(game);
		expect(three.rooms.plans[2]!.seconds).toEqual([300, 240, 180, 120, 60, 60]);
		expect(problems(three)).toEqual([]);
		expect(withoutPlan(three, 2)).toEqual(game);
		// The first is every table's.
		expect(withoutPlan(game, 0)).toBe(game);
		let all = game;
		for (let n = 0; n < 12; n++) all = withNewPlan(all);
		expect(all.rooms.plans).toHaveLength(10);
		expect(canAddPlan(all)).toBe(false);
		expect(problems(all)).toEqual([]);
	});

	it('need more players only past the first choice, with a row for every table', () => {
		const late = withPlanFrom(game, 1, 15);
		expect(late.rooms.plans[1]!.from).toBe(15);
		expect(sends(late, 1).map((row) => row.from)).toEqual([15, 18, 22, 30]);
		expect(sends(late, 1)[0]!.each).toEqual([3, 2, 2, 1, 1]);
		expect(problems(late)).toEqual([]);
		expect(withPlanFrom(game, 1, 6).rooms.plans[1]!.from).toBeUndefined();
		expect(withPlanFrom(game, 0, 9)).toBe(game);
	});

	it('fit the players the game is for', () => {
		const small = withRoomsPlayers(game, 4, 10);
		expect(small.setup).toEqual({ min: 4, max: 10 });
		expect(sends(small)).toEqual([{ from: 4, each: [1, 1, 1] }]);
		expect(small.rooms.plans[1]!.from).toBe(10);
		expect(problems(small)).toEqual([]);
		const big = withRoomsPlayers(game, 12, 30);
		expect(sends(big)[0]).toEqual({ from: 12, each: [2, 1, 1] });
		expect(big.rooms.plans[1]!.from).toBeUndefined();
		expect(problems(big)).toEqual([]);
	});
});

describe('who goes over', () => {
	it('is set for each round, by table size', () => {
		expect(sends(withHostages(game, 0, 1, 2, 4))[1]).toEqual({ from: 11, each: [2, 1, 4] });
		expect(rowFor(game.rooms.plans[0]!, 6)).toBe(0);
		expect(rowFor(game.rooms.plans[0]!, 21)).toBe(1);
		expect(rowFor(game.rooms.plans[0]!, 22)).toBe(2);
	});

	it('gains a row for bigger tables, up to the biggest', () => {
		const more = withNewRow(game, 0);
		expect(sends(more)[3]).toEqual({ from: 27, each: [3, 2, 1] });
		expect(problems(more)).toEqual([]);
		expect(canAddRow(withNewRow(more, 0), 0)).toBe(false);
		expect(canAddRow(game, 1)).toBe(false);
		expect(withoutRow(more, 0, 3)).toEqual(game);
		expect(withoutRow(game, 0, 0)).toBe(game);
	});

	it('keeps its rows in order', () => {
		expect(rowRange(game, 0, 0)).toEqual({ min: 6, max: 6 });
		expect(rowRange(game, 0, 1)).toEqual({ min: 7, max: 21 });
		expect(rowRange(game, 0, 2)).toEqual({ min: 12, max: 30 });
		expect(problems(withRowFrom(game, 0, 1, 21))).toEqual([]);
	});
});

describe('its cards', () => {
	it('are added on neither side, with a way to win', () => {
		const more = withNewRoomsCard(game, 'Tinker');
		expect(card(more, 'tinker')).toMatchObject({ alignment: 'grey', wins: { predicts: true } });
		expect(problems(withCardText(more, 'tinker', 'ability', 'Guess well'))).toEqual([]);
		expect(withoutCard(more, 'tinker')).toEqual(game);
	});

	it('keep the ones every table needs', () => {
		for (const id of ['mayor', 'dynamiter', 'blue', 'red', 'bookmaker'])
			expect(canRemoveCard(game, id)).toBe(false);
		expect(withoutCard(game, 'mayor')).toBe(game);
		expect(canRemoveCard(game, 'challenger')).toBe(true);
	});

	it('win with their side on it, and by themselves off it', () => {
		expect(canChangeTeam(game, 'dynamiter')).toBe(false);
		expect(canChangeTeam(game, 'red')).toBe(false);
		const red = withCardTeam(game, 'challenger', 'red');
		expect(card(red, 'challenger')).not.toHaveProperty('wins');
		expect(problems(red)).toEqual([]);
		expect(card(withCardTeam(red, 'challenger', 'grey'), 'challenger')!.wins).toEqual({
			predicts: true
		});
	});

	it('take over how another is dealt', () => {
		const odd = withDealt(game, 'challenger', 'odd');
		expect(card(odd, 'challenger')!.dealt).toBe('odd');
		expect(card(odd, 'bookmaker')).not.toHaveProperty('dealt');
		expect(problems(odd)).toEqual([]);
		const rest = withDealt(withCardTeam(game, 'challenger', 'red'), 'challenger', 'rest');
		expect(card(rest, 'red')).not.toHaveProperty('dealt');
		expect(problems(rest)).toEqual([]);
		expect(canDeal(game, 'challenger', 'rest')).toBe(false);
		expect(canDeal(game, 'bookmaker', undefined)).toBe(false);
		expect(canDeal(game, 'dynamiter', 'odd')).toBe(false);
		expect(withDealt(game, 'bookmaker', undefined)).toBe(game);
	});

	it('win as set', () => {
		expect(problems(withWins(game, 'challenger', { with: 'dynamiter' }))).toEqual([]);
	});
});

describe('who decides the game', () => {
	it('is one card of each side, or the two swapped', () => {
		expect(deciderChoices(game, 'seek').map(({ id }) => id)).toEqual(['mayor', 'dynamiter']);
		const swapped = withDecider(game, 'seek', 'mayor');
		expect(swapped.rooms.meet).toEqual({ seek: 'mayor', hide: 'dynamiter' });
		expect(swapped.types).toEqual(game.types);
		expect(problems(swapped)).toEqual([]);
	});

	it('hands its place on, and whoever won by it follows', () => {
		const red = withCardTeam(game, 'challenger', 'red');
		expect(deciderChoices(red, 'seek').map(({ id }) => id)).toContain('challenger');
		const next = withDecider(red, 'seek', 'challenger');
		expect(next.rooms.meet).toEqual({ seek: 'challenger', hide: 'mayor' });
		expect(card(next, 'drifter')!.wins).toEqual({ away: 'challenger' });
		expect(card(next, 'daredevil')!.wins).toEqual({ with: 'challenger' });
		expect(card(next, 'deputy')!.wins).toEqual({ with: 'mayor' });
		expect(problems(next)).toEqual([]);
		expect(withDecider(game, 'hide', 'mayor')).toBe(game);
	});

	it('says when a colour is enough to show', () => {
		expect(withColourFrom(game, undefined).rooms).not.toHaveProperty('colourFrom');
		expect(withColourFrom(game, 8).rooms.colourFrom).toBe(8);
	});
});
