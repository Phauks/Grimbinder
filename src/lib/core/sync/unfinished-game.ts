/**
 * A game its people left half way, kept so they can come back to it (plan M259; Trevor,
 * 2027-01-01: "Make sure that players can save mid-game and return later?", his pick "Yes, by
 * itself, for 30 days"). Nobody saves anything: the room server holds the seats, hands and piles,
 * so nothing hidden ever leaves it. Once the room would have been deleted (`roomIdleMs`) it rests
 * instead (worker/room-rest.ts): only the game stays, so its chat still goes when the privacy page
 * says it does, and only a device that was in the game wakes it.
 */
import { everyTown, type TownGame } from './room-game-towns.ts';
import { partyGoesOn, partyWithoutLeavers } from './room-party.ts';
import { waitingAtRest } from './room-waiting.ts';
import type { PublicGameState } from './public-projection.ts';
import type { RoomState } from './room.ts';

/** A room with an unfinished game is deleted this long after anyone last used it. */
export const UNFINISHED_MS = 30 * 24 * 60 * 60 * 1000;

/**
 * Whether the room has a game to come back to: one with no Storyteller that isn't over, pieces on
 * its open table, or a Storyteller's game that began and hasn't ended. The last is on the
 * Storyteller's device anyway, so its room is kept only for people who have a seat there.
 */
export function isUnfinished(room: RoomState, piecesOut: boolean): boolean {
	if (partyGoesOn(room) || (piecesOut && !!room.lobby?.open)) return true;
	return everyTown(room).some(({ gameId, public: table, ended, members }) => {
		const begun = !!gameId && !!table?.now && table.now.kind !== 'setup';
		return begun && ended?.gameId !== gameId && members.some((m) => m.seatId);
	});
}

/** What of the room is the game. Anything else it holds, now or later, goes as it rests. */
const GAME = [
	'schemaVersion',
	'formerHost',
	'gameId',
	'seatStats',
	'roles',
	'nominating',
	'nominationVote',
	'secretChoice',
	'travellerPick',
	'seatingOpen',
	'stage',
	'slowVotes',
	'slowPlans',
	'art',
	'soundPacks',
	'needs',
	'lobby',
	'noSpectators',
	'spectatorsMuted'
] as const satisfies readonly (keyof RoomState)[];

/** The table without anyone's look or the words on the Storyteller's profile. */
function tableAtRest({ storyteller: _look, seats, ...table }: PublicGameState): PublicGameState {
	void _look;
	return {
		...table,
		seats: seats.map(({ avatar: _avatar, frame: _frame, ...seat }) => {
			void [_avatar, _frame];
			return seat;
		})
	};
}

/** One game of the room's: its only one, or one town's. */
function gameAtRest(room: TownGame): TownGame {
	const kept = GAME.flatMap((part) => (room[part] === undefined ? [] : [[part, room[part]]]));
	const given = room.nightInfo?.filter(({ kind }) => kind !== 'grimoire');
	return {
		...(Object.fromEntries(kept) as Pick<TownGame, (typeof GAME)[number]>),
		...(room.public && { public: tableAtRest(room.public) }),
		...(given?.length && { nightInfo: given })
	};
}

/**
 * The room as it rests: its game, and its people by name and seat. Their devices send their looks
 * again as they come back. Nothing they wrote to each other stays, and nothing anyone agreed to:
 * they are asked again.
 */
export function atRest(room: RoomState): RoomState {
	return {
		...gameAtRest(room),
		hostKeyHash: room.hostKeyHash,
		...(room.townGames && { townGames: room.townGames }),
		...(room.otherTowns && { otherTowns: room.otherTowns.map(gameAtRest) }),
		members: room.members.map(({ memberId, name, seatId, game, inTown }) => ({
			memberId,
			...(name !== undefined && { name }),
			...(seatId !== undefined && { seatId }),
			...(game !== undefined && { game }),
			...(inTown !== undefined && { inTown })
		})),
		...(room.party && { party: partyWithoutLeavers(room) }),
		// Who was taken out stays out.
		...(room.removed && {
			removed: room.removed.map(({ memberId, name }) => ({ memberId, ...(name && { name }) }))
		}),
		...(room.waiting && { waiting: waitingAtRest(room) })
	};
}
