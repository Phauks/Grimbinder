import { describe, expect, it } from 'vitest';
import { scenario, type Scenario, type SeatRef } from '#lib/core/testing/scenario.ts';
import { committedGameData } from '#lib/core/testing/committed-data.ts';
import { loadScript, toScript } from '#lib/core/data/script.ts';
import { collectionScripts, SCRIPT_COLLECTIONS } from '#lib/core/data/script-collections.ts';
import type { ReminderLabel } from '#lib/core/data/types.ts';
import type { Game, ReminderId } from '#lib/core/model/types.ts';
import { nominationOffer, phoneVote } from './phone-vote.ts';
import { publicProjection } from './public-projection.ts';
import { WEREWOLF } from '#lib/core/testing/games/index.ts';

const vote = (s: Scenario, nominee: SeatRef, game = s.game) => {
	const traveller = (seat: { characterId?: string }) =>
		s.characters.get(seat.characterId ?? '')?.type === 'traveller';
	const { seats } = publicProjection(game, traveller, undefined, undefined, s.characters);
	return phoneVote(game, seats, s.seat(nominee), s.characters)!;
};
const seats = (s: Scenario, ...who: SeatRef[]) => who.map((w) => s.seat(w));

/** `s` with `seat` sent out of the village by Ultimate Werewolf's Old Hag. */
function sentAway(s: Scenario, seat: SeatRef) {
	const collection = SCRIPT_COLLECTIONS.find((c) => c.id === 'ultimate-werewolf')!;
	const { script } = loadScript(collectionScripts(collection)[0].json, committedGameData());
	const characters = new Map(script!.characters.map((c) => [c.id, c]));
	const game = structuredClone({ ...s.game, script: toScript(script!) });
	game.seats[s.seat(seat)].reminders.push({
		reminderId: 'r1' as ReminderId,
		characterId: 'oldhag',
		label: 'Banished' as ReminderLabel
	});
	return { game, characters };
}

describe('opening a vote on players’ phones', () => {
	const cast = ['chef', 'empath', 'monk', 'saint', 'imp'];

	it('counts one at a time round the table, ending with the nominated player', () => {
		const s = scenario(cast).nominate('chef', 'monk');
		expect(vote(s, 'monk')).toEqual({
			counting: 'sequence',
			order: seats(s, 'saint', 'imp', 'chef', 'empath', 'monk'),
			barred: [],
			needed: 3,
			secret: false
		});
	});

	it('bars a dead player whose vote is spent, not one who still has it', () => {
		const s = scenario(cast)
			.dies('chef', 'imp')
			.dies('empath', 'imp')
			.do((g) => ({ type: 'SpendGhostVote', seatId: g.seat('chef') }));
		expect(vote(s, 'imp').barred).toEqual(seats(s, 'chef'));
	});

	it('asks a later nominee for more votes than the most so far, once that was enough', () => {
		const first = scenario(cast).nominate('chef', 'monk');
		const voted = (...who: SeatRef[]) =>
			first.do((g) => ({
				type: 'RecordVotes',
				entryId: g.game.today.entries.at(-1)!.entryId,
				voters: who.map((w) => g.seat(w))
			}));
		expect(vote(voted('chef', 'empath'), 'imp').needed).toBe(3);
		expect(vote(voted('chef', 'empath', 'saint'), 'imp').needed).toBe(4);
	});

	it('follows the Voudon the town knows, whether or not its ability works', () => {
		const s = scenario(['voudon', 'chef', 'empath', 'monk', 'saint', 'imp']).dies('chef', 'imp');
		for (const game of [s, s.poisoned('voudon')]) {
			expect(vote(game, 'imp')).toMatchObject({
				needed: 1,
				barred: seats(s, 'empath', 'monk', 'saint', 'imp')
			});
		}
	});

	it('says what the Bureaucrat’s and the Thief’s marked votes are worth', () => {
		// https://wiki.bloodontheclocktower.com/Bureaucrat and /Thief.
		const s = scenario(['bureaucrat', 'thief', ...cast]);
		expect(vote(s, 'imp').worth).toBeUndefined();
		const marked = s
			.reminder('chef', 'bureaucrat', '3 Votes')
			.reminder('monk', 'thief', 'Negative Vote');
		const worth = { [s.seat('chef')]: 3, [s.seat('monk')]: -1 };
		expect(vote(marked, 'imp').worth).toEqual(worth);
		const { seats: town } = publicProjection(
			marked.game,
			() => false,
			undefined,
			undefined,
			s.characters
		);
		expect(nominationOffer(marked.game, town, true, s.characters)?.worth).toEqual(worth);
	});

	it('asks a later nominee for more than the votes counted, not the hands', () => {
		const s = scenario(['bureaucrat', ...cast])
			.reminder('chef', 'bureaucrat', '3 Votes')
			.nominate('empath', 'monk')
			.do((g) => ({
				type: 'RecordVotes',
				entryId: g.game.today.entries.at(-1)!.entryId,
				voters: [g.seat('chef'), g.seat('empath')]
			}));
		expect(vote(s, 'imp').needed).toBe(5);
	});

	it('keeps an Organ Grinder’s votes secret', () => {
		expect(vote(scenario(['organgrinder', ...cast]), 'imp').secret).toBe(true);
	});

	it('counts every hand together in a game that votes at once, where the dead have none', () => {
		const s = scenario(cast).dies('chef', 'imp');
		const game = {
			...s.game,
			script: { ...s.game.script, meta: { name: 'Classic', game: WEREWOLF } }
		};
		expect(vote(s, 'imp', game)).toMatchObject({
			counting: 'together',
			barred: seats(s, 'chef'),
			needed: 3
		});
	});

	// https://rulespal.com/ultimate-werewolf-ultimate-edition/rulebook, Old Hag: the player sent
	// away can't vote that day.
	it('bars a living player sent away for the day, as the Moderator told the town', () => {
		const s = scenario(cast);
		const { game, characters } = sentAway(s, 'empath');
		const { seats: town } = publicProjection(game, () => false, undefined, undefined, characters);
		expect(phoneVote(game, town, s.seat('imp'), characters)?.barred).toEqual(seats(s, 'empath'));
	});
});

// Trevor, 2026-12-22: "Clocktower should allow nominations and view without storyteller".
describe('whom players may nominate from their own devices', () => {
	const cast = ['chef', 'empath', 'monk', 'saint', 'imp'];
	const offer = (s: Scenario, game = s.game, day = true) => {
		const traveller = (seat: { characterId?: string }) =>
			s.characters.get(seat.characterId ?? '')?.type === 'traveller';
		const { seats } = publicProjection(game, traveller, undefined, undefined, s.characters);
		return nominationOffer(game, seats, day, s.characters);
	};

	it('lets each living player nominate once a day, and each player be nominated once', () => {
		// Each player nominates once a day and is nominated once a day
		// (https://wiki.bloodontheclocktower.com/Rules_Explanation).
		const s = scenario(cast).dies('chef', 'imp').nominate('empath', 'chef');
		expect(offer(s)).toMatchObject({
			by: seats(s, 'monk', 'saint', 'imp'),
			of: seats(s, 'empath', 'monk', 'saint', 'imp'),
			seats: seats(s, ...cast),
			counting: 'sequence',
			needed: 2
		});
	});

	it('lets nobody nominate out of the day', () => {
		const s = scenario(cast);
		expect(offer(s, s.game, false)?.by).toEqual([]);
	});

	it('leaves nominating to the Storyteller while a Bishop the town knows is alive', () => {
		// https://wiki.bloodontheclocktower.com/Bishop: "Only the Storyteller can nominate."
		const s = scenario(['bishop', ...cast]);
		expect(offer(s)?.by).toEqual([]);
		expect(offer(s.dies('bishop', 'imp'))?.by).toEqual(seats(s, ...cast));
	});

	it('lets a Traveller nominate, but not be nominated, as they are exiled instead', () => {
		const s = scenario(['beggar', ...cast]);
		expect(offer(s)).toMatchObject({ by: seats(s, 'beggar', ...cast), of: seats(s, ...cast) });
	});

	// https://rulespal.com/ultimate-werewolf-ultimate-edition/rulebook, Old Hag: the player sent
	// away takes no part in the day.
	it('leaves out a player sent away for the day, both ways', () => {
		const s = scenario(cast);
		const { game, characters } = sentAway(s, 'empath');
		const meta = { ...game.script.meta, ruleset: undefined };
		const byPlayers = { ...game, script: { ...game.script, meta } } as Game;
		const { seats: town } = publicProjection(
			byPlayers,
			() => false,
			undefined,
			undefined,
			characters
		);
		const others = seats(s, 'chef', 'monk', 'saint', 'imp');
		expect(nominationOffer(byPlayers, town, true, characters)).toMatchObject({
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
