import { describe, expect, it } from 'vitest';
import { scenario, type Scenario, type SeatRef } from '#lib/core/testing/scenario.ts';
import { testGameData } from '#lib/core/testing/game-data.ts';
import { loadScript, toScript } from '#lib/core/data/script.ts';
import type { ReminderLabel } from '#lib/core/data/types.ts';
import type { Game, ReminderId } from '#lib/core/model/types.ts';
import { nominationOffer, phoneVote, spendsGhostVote, type NominationStage } from './phone-vote.ts';
import { publicProjection } from './public-projection.ts';
import { BAR_THE_DOORS_FILE, classicScript, WEREWOLF } from '#lib/core/testing/games/index.ts';

const vote = (s: Scenario, nominee: SeatRef, game = s.game) => {
	const traveller = (seat: { characterId?: string }) =>
		s.characters.get(seat.characterId ?? '')?.type === 'traveller';
	const { seats } = publicProjection(game, traveller, undefined, undefined, s.characters);
	return phoneVote(game, seats, s.seat(nominee), s.characters)!;
};
const seats = (s: Scenario, ...who: SeatRef[]) => who.map((w) => s.seat(w));

/** `s` with `seat` sent out of the village by Bar the Doors' Coach Driver. */
function sentAway(s: Scenario, seat: SeatRef) {
	const { script } = loadScript(classicScript(BAR_THE_DOORS_FILE), testGameData());
	const characters = new Map(script!.characters.map((c) => [c.id, c]));
	const game = structuredClone({ ...s.game, script: toScript(script!) });
	game.seats[s.seat(seat)].reminders.push({
		reminderId: 'r1' as ReminderId,
		characterId: 'coachdriver',
		label: 'Out Of Town' as ReminderLabel
	});
	return { game, characters };
}

describe('opening a vote on players’ phones', () => {
	const cast = ['cardcounter', 'pianoplayer', 'deputy', 'folkhero', 'outlaw'];

	it('counts one at a time round the table, ending with the nominated player', () => {
		const s = scenario(cast).nominate('cardcounter', 'deputy');
		expect(vote(s, 'deputy')).toEqual({
			counting: 'sequence',
			order: seats(s, 'folkhero', 'outlaw', 'cardcounter', 'pianoplayer', 'deputy'),
			barred: [],
			needed: 3,
			secret: false
		});
	});

	it('bars a dead player whose vote is spent, not one who still has it', () => {
		const s = scenario(cast)
			.dies('cardcounter', 'outlaw')
			.dies('pianoplayer', 'outlaw')
			.do((g) => ({ type: 'SpendGhostVote', seatId: g.seat('cardcounter') }));
		expect(vote(s, 'outlaw').barred).toEqual(seats(s, 'cardcounter'));
	});

	it('asks a later nominee for more votes than the most so far, once that was enough', () => {
		const first = scenario(cast).nominate('cardcounter', 'deputy');
		const voted = (...who: SeatRef[]) =>
			first.do((g) => ({
				type: 'RecordVotes',
				entryId: g.game.today.entries.at(-1)!.entryId,
				voters: who.map((w) => g.seat(w))
			}));
		expect(vote(voted('cardcounter', 'pianoplayer'), 'outlaw').needed).toBe(3);
		expect(vote(voted('cardcounter', 'pianoplayer', 'folkhero'), 'outlaw').needed).toBe(4);
	});

	it('follows the Seance Leader the town knows, whether or not its ability works', () => {
		const s = scenario([
			'seanceleader',
			'cardcounter',
			'pianoplayer',
			'deputy',
			'folkhero',
			'outlaw'
		]).dies('cardcounter', 'outlaw');
		for (const game of [s, s.poisoned('seanceleader')]) {
			expect(vote(game, 'outlaw')).toMatchObject({
				needed: 1,
				barred: seats(s, 'pianoplayer', 'deputy', 'folkhero', 'outlaw')
			});
		}
	});

	it('says what the Election Official’s and the Vote Snatcher’s marked votes are worth', () => {
		// Election Official and /Vote Snatcher.
		const s = scenario(['electionofficial', 'votesnatcher', ...cast]);
		expect(vote(s, 'outlaw').worth).toBeUndefined();
		const marked = s
			.reminder('cardcounter', 'electionofficial', '3 Votes')
			.reminder('deputy', 'votesnatcher', 'Negative Vote');
		const worth = { [s.seat('cardcounter')]: 3, [s.seat('deputy')]: -1 };
		expect(vote(marked, 'outlaw').worth).toEqual(worth);
		const { seats: town } = publicProjection(
			marked.game,
			() => false,
			undefined,
			undefined,
			s.characters
		);
		expect(nominationOffer(marked.game, town, 'open', s.characters)?.worth).toEqual(worth);
	});

	it('asks a later nominee for more than the votes counted, not the hands', () => {
		const s = scenario(['electionofficial', ...cast])
			.reminder('cardcounter', 'electionofficial', '3 Votes')
			.nominate('pianoplayer', 'deputy')
			.do((g) => ({
				type: 'RecordVotes',
				entryId: g.game.today.entries.at(-1)!.entryId,
				voters: [g.seat('cardcounter'), g.seat('pianoplayer')]
			}));
		expect(vote(s, 'outlaw').needed).toBe(5);
	});

	it('keeps an Ballot Burner’s votes secret', () => {
		expect(vote(scenario(['ballotburner', ...cast]), 'outlaw').secret).toBe(true);
	});

	it('counts every hand together in a game that votes at once, where the dead have none', () => {
		const s = scenario(cast).dies('cardcounter', 'outlaw');
		const game = {
			...s.game,
			script: { ...s.game.script, meta: { name: 'Classic', game: WEREWOLF } }
		};
		expect(vote(s, 'outlaw', game)).toMatchObject({
			counting: 'together',
			barred: seats(s, 'cardcounter'),
			needed: 3
		});
	});

	// Bar the Doors' Coach Driver: the player sent out of town can't vote that day.
	it('bars a living player sent away for the day, as the Moderator told the town', () => {
		const s = scenario(cast);
		const { game, characters } = sentAway(s, 'pianoplayer');
		const { seats: town } = publicProjection(game, () => false, undefined, undefined, characters);
		expect(phoneVote(game, town, s.seat('outlaw'), characters)?.barred).toEqual(
			seats(s, 'pianoplayer')
		);
	});
});

// Trevor, 2026-12-22: "Clocktower should allow nominations and view without storyteller".
describe('whom players may nominate from their own devices', () => {
	const cast = ['cardcounter', 'pianoplayer', 'deputy', 'folkhero', 'outlaw'];
	const offer = (s: Scenario, game = s.game, stage: NominationStage = 'open') => {
		const traveller = (seat: { characterId?: string }) =>
			s.characters.get(seat.characterId ?? '')?.type === 'traveller';
		const { seats } = publicProjection(game, traveller, undefined, undefined, s.characters);
		return nominationOffer(game, seats, stage, s.characters);
	};

	it('lets each living player nominate once a day, and each player be nominated once', () => {
		// Each player nominates once a day and is nominated once a day
		// (Rules Explanation).
		const s = scenario(cast).dies('cardcounter', 'outlaw').nominate('pianoplayer', 'cardcounter');
		expect(offer(s)).toMatchObject({
			by: seats(s, 'deputy', 'folkhero', 'outlaw'),
			of: seats(s, 'pianoplayer', 'deputy', 'folkhero', 'outlaw'),
			seats: seats(s, ...cast),
			counting: 'sequence',
			needed: 2
		});
	});

	it('lets nobody nominate out of the day', () => {
		const s = scenario(cast);
		expect(offer(s, s.game, 'not-day')?.by).toEqual([]);
		expect(offer(s, s.game, 'not-day')).not.toHaveProperty('closed');
	});

	// Trevor, 2026-12-24: "Do not allow nominations until storyteller has opened nominations".
	it('lets nobody nominate before the Storyteller opens nominations, and says so', () => {
		const s = scenario(cast);
		expect(offer(s, s.game, 'closed')).toMatchObject({ by: [], closed: true });
		expect(offer(s)).not.toHaveProperty('closed');
	});

	it('leaves nominating to the Storyteller while a Presiding Officer the town knows is alive', () => {
		// Presiding Officer: nominations are the Storyteller’s alone.
		const s = scenario(['presidingofficer', ...cast]);
		expect(offer(s)?.by).toEqual([]);
		// They never open to players, so none is told to wait.
		expect(offer(s, s.game, 'closed')).not.toHaveProperty('closed');
		expect(offer(s.dies('presidingofficer', 'outlaw'))?.by).toEqual(seats(s, ...cast));
	});

	it('lets a Traveller nominate, but not be nominated, as they are exiled instead', () => {
		const s = scenario(['panhandler', ...cast]);
		expect(offer(s)).toMatchObject({ by: seats(s, 'panhandler', ...cast), of: seats(s, ...cast) });
	});

	// Bar the Doors' Coach Driver: the player sent out of town takes no part in the day.
	it('leaves out a player sent away for the day, both ways', () => {
		const s = scenario(cast);
		const { game, characters } = sentAway(s, 'pianoplayer');
		const meta = { ...game.script.meta, ruleset: undefined, game: undefined };
		const byPlayers = { ...game, script: { ...game.script, meta } } as Game;
		const { seats: town } = publicProjection(
			byPlayers,
			() => false,
			undefined,
			undefined,
			characters
		);
		const others = seats(s, 'cardcounter', 'deputy', 'folkhero', 'outlaw');
		expect(nominationOffer(byPlayers, town, 'open', characters)).toMatchObject({
			by: others,
			of: others
		});
	});

	it('is not offered in a game whose host records nominations', () => {
		const s = scenario(cast);
		const meta = { name: 'Classic', game: WEREWOLF };
		expect(offer(s, { ...s.game, script: { ...s.game.script, meta } })).toBeUndefined();
	});
});

// Trevor, 2026-12-24: "Show special / different vote button when a player is dead and using
// their ghost vote".
describe('spendsGhostVote', () => {
	const town = (s: Scenario) =>
		publicProjection(
			s.game,
			(seat) => s.characters.get(seat.characterId ?? '')?.type === 'traveller',
			undefined,
			undefined,
			s.characters
		).seats;

	it('is a dead player with their ghost vote left', () => {
		const s = scenario(['cardcounter', 'pianoplayer', 'deputy', 'folkhero', 'outlaw']).dies(
			'cardcounter',
			'outlaw'
		);
		expect(spendsGhostVote(town(s), s.seat('cardcounter'), s.characters)).toBe(true);
		expect(spendsGhostVote(town(s), s.seat('deputy'), s.characters)).toBe(false);
		const used = town(s).map((seat) =>
			seat.dead ? { ...seat, ghostVote: 'used' as const } : seat
		);
		expect(spendsGhostVote(used, s.seat('cardcounter'), s.characters)).toBe(false);
	});

	it('is nobody while a Seance Leader lets the dead vote without one', () => {
		// Seance Leader
		const s = scenario(['seanceleader', 'cardcounter', 'pianoplayer', 'deputy', 'outlaw']).dies(
			'cardcounter',
			'outlaw'
		);
		expect(spendsGhostVote(town(s), s.seat('cardcounter'), s.characters)).toBe(false);
	});
});
