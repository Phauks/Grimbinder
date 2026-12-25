/**
 * The board that goes with a question about a live game (plan M159, Trevor 2026-12-23): the
 * characters and reminders as they stand, and nothing else. It is built up from the game as it is
 * now, never by taking things out of the saved one, whose log has every name and note that was
 * ever in it. So something new in a game stays out until it is added here.
 */
import { SAVED_GAME_VERSION, type GameEvent, type SavedGame } from '#lib/core/engine/index.ts';
import type {
	Game,
	GameId,
	Reminder,
	ReminderInstance,
	Seat,
	SeatOverride
} from '#lib/core/model/index.ts';
import type { PlayerName } from '#lib/core/data/index.ts';

const reminderOnly = ({ characterId, label, ownerSeatId }: Reminder): Reminder => ({
	characterId,
	label,
	...(ownerSeatId !== undefined && { ownerSeatId })
});

/** A reminder without the Storyteller's own words on it. */
function bareReminder(reminder: ReminderInstance): ReminderInstance {
	const { reminderId, symbol, symbolColour, symbolFill, like, countsUp, effect, madAs } = reminder;
	return {
		...reminderOnly(reminder),
		reminderId,
		...(symbol !== undefined && { symbol }),
		...(symbolColour !== undefined && { symbolColour }),
		...(symbolFill && { symbolFill }),
		...(like && { like: reminderOnly(like) }),
		...(countsUp !== undefined && { countsUp }),
		...(effect && { effect: { kind: effect.kind, night: effect.night } }),
		...(madAs !== undefined && { madAs })
	};
}

/** An override without its note. */
const bareOverride = ({ field, value }: SeatOverride) => ({ field, value }) as SeatOverride;

function seatEvents(seat: Seat, name: PlayerName): GameEvent[] {
	const { seatId } = seat;
	const events: GameEvent[] = [{ type: 'SeatRenamed', seatId, playerName: name }];
	if (seat.notInPlay) events.push({ type: 'SeatInPlaySet', seatId, inPlay: false });
	if (seat.noPlayer) events.push({ type: 'NoPlayerSet', seatId, noPlayer: true });
	if (seat.characterId !== undefined) {
		events.push({
			type: 'CharacterAssigned',
			seatId,
			characterId: seat.characterId,
			...(seat.alignment !== undefined && { alignment: seat.alignment }),
			...(seat.changedBy && { by: seat.changedBy.via })
		});
	}
	for (const { characterId, via } of seat.abilities ?? []) {
		events.push({
			type: 'AbilityGiven',
			seatId,
			ability: { characterId, ...(via !== undefined && { via }) }
		});
	}
	for (const override of seat.overrides) {
		events.push({ type: 'OverrideSet', seatId, override: bareOverride(override) });
	}
	if (seat.dead) {
		events.push({
			type: 'DeathSet',
			seatId,
			dead: true,
			...(seat.deathCause !== undefined && { cause: seat.deathCause }),
			...(seat.impairedAtDeath && { impaired: true })
		});
	}
	if (seat.ghostVoteUsed) events.push({ type: 'GhostVoteSpent', seatId });
	if (seat.voteTokens) events.push({ type: 'VoteTokensSet', seatId, count: seat.voteTokens });
	for (const reminder of seat.reminders) {
		events.push({ type: 'ReminderAdded', seatId, reminder: bareReminder(reminder) });
	}
	return events;
}

/**
 * `game` as a saved game of one change, under an id of its own: `seatName` names each seat by its
 * number round the table, from 1. Bluffs stay out, as do what the players were called, every note
 * and everything that was logged.
 */
export function questionBoard(
	game: Game,
	gameId: GameId,
	seatName: (number: number) => string
): SavedGame {
	const events: GameEvent[] = [
		{
			type: 'GameCreated',
			gameId,
			createdAt: 0,
			script: game.script,
			seatIds: [...game.seating]
		},
		// First, so that a token counts as placed today, not before the game's first dawn.
		...game.pastDays.map((): GameEvent => ({ type: 'DayStarted', at: 0 })),
		...(game.rules ?? []).map((rule): GameEvent => ({ type: 'RuleAdded', rule })),
		...(game.optionalRules ?? []).map((characterId): GameEvent => ({
			type: 'OptionalRuleSet',
			characterId,
			on: true
		})),
		...(game.storytellerAbilities ?? []).map(({ via, characterId }): GameEvent => ({
			type: 'StorytellerAbilitySet',
			via,
			characterId
		})),
		...game.seating.flatMap((id, i) => seatEvents(game.seats[id], seatName(i + 1) as PlayerName)),
		...(game.reincarnated ?? []).map((seatId): GameEvent => ({ type: 'SeatReincarnated', seatId })),
		...Object.entries(game.pretend ?? {}).map(([seatId, characterId]): GameEvent => ({
			type: 'PretendSet',
			seatId: seatId as Seat['seatId'],
			characterId
		})),
		...Object.entries(game.ruleReminders).flatMap(([characterId, held]) =>
			held.map((reminder): GameEvent => ({
				type: 'RuleReminderAdded',
				characterId,
				reminder: bareReminder(reminder)
			}))
		),
		...game.looseReminders.map((reminder): GameEvent => ({
			type: 'LooseReminderPlaced',
			reminder: bareReminder(reminder)
		}))
	];
	return {
		schemaVersion: SAVED_GAME_VERSION,
		gameId,
		savedAt: 0,
		log: { entries: [{ at: 0, command: 'CreateGame', events }], cursor: 1 }
	};
}
