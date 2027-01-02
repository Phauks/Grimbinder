/**
 * What the page a game is streamed through is told (plan M175). Built field by field from what
 * the whole table sees, never by copying a player's view and taking things out, so nothing new
 * reaches it by default. Someone who hasn't said yes is their seat's number and what the table
 * sees of that seat: no name, no picture, and no speaker id to match to a voice or face.
 */
import type { TableView } from '../elections/game.ts';
import type { PartyFile } from '../party/registry.ts';
import { nominationVoteView, type NominationVoteView } from '../sync/room-nomination-vote.ts';
import { partyHostView, partySeats } from '../sync/room-party.ts';
import type { PublicGameState, PublicSeat } from '../sync/public-projection.ts';
import { carriesPeople, STORYTELLER, type VoiceState } from '../sync/room-voice.ts';
import type { RoomMember, RoomState } from '../sync/room.ts';
import type { ShownChat } from './stream-chat.ts';
import { canStream, namedOnStream, type StreamLayout, type StreamState } from './stream-rules.ts';
import { streamedTable, tablePeople, tableSeatId } from './stream-table.ts';

/** Someone who said yes, as the page may show them. */
export type StreamedPerson = Pick<RoomMember, 'name' | 'picture' | 'avatar' | 'frame'> & {
	/** Whose voice and camera arriving in the call are theirs. */
	speaker: string;
};

export interface StreamSeat extends Pick<
	PublicSeat,
	'dead' | 'ghostVote' | 'votes' | 'traveller' | 'revealed' | 'notInPlay'
> {
	/** The seat's id on the board, or its place in a game with no Storyteller. */
	seatId: string;
	/** 1-based, clockwise. */
	number: number;
	/** Absent for someone who hasn't said yes. */
	person?: StreamedPerson;
}

const ELECTION_PARTS = [
	'round',
	'phase',
	'leader',
	'nominated',
	'voted',
	'quests',
	'failed',
	'enacted',
	'deck',
	'discard'
] as const satisfies (keyof TableView)[];
/** An election game's table: its tracks and who is up for election, with no names or log. */
export type StreamedElection = Pick<TableView, (typeof ELECTION_PARTS)[number]>;

const BOARD_PARTS = [
	'layout',
	'timer',
	'now',
	'look',
	'ruleCharacters'
] as const satisfies (keyof PublicGameState)[];
/** The Storyteller's board as every phone draws it, without the people round it. */
export type StreamedBoard = Pick<PublicGameState, (typeof BOARD_PARTS)[number]>;

export interface ShownStream {
	type: 'stream-view';
	layout: StreamLayout;
	/** The room's call is on, so voices and faces may come. */
	call: boolean;
	/** The town sleeps: no voices or faces come, whatever anyone said yes to. */
	asleep: boolean;
	seats: StreamSeat[];
	/** The script's name, as the table reads it. */
	script?: string;
	/** The game has a Storyteller; `person` once they said yes too. */
	storyteller?: { person?: StreamedPerson };
	board?: StreamedBoard;
	vote?: NominationVoteView;
	/** The game with no Storyteller being played, with its file when it has its own. */
	party?: { kind: string; file?: PartyFile };
	election?: StreamedElection;
	/** The open table its people are at; what lies on it comes apart (stream-table.ts). */
	table?: { name?: string };
	/** Chat's guesses, while the streamer has them on. */
	chat?: ShownChat;
}

function picked<T extends object, K extends keyof T>(from: T, keys: readonly K[]): Pick<T, K> {
	const out: Partial<Pick<T, K>> = {};
	for (const key of keys) if (from[key] !== undefined) out[key] = from[key];
	return out as Pick<T, K>;
}

/** The town sleeps: the call's phase says so, or the Storyteller's board, whichever is first. */
export const townAsleep = (room: RoomState, voice: VoiceState | undefined): boolean =>
	voice?.phase === 'night' || (!room.party && room.public?.now?.kind === 'night');

/** What the page shows now; nothing while nobody streams. `title`: the script's or the table's name. */
export function streamView(
	state: StreamState,
	room: RoomState,
	voice: VoiceState | undefined,
	now: number,
	title?: string
): ShownStream | undefined {
	if (!state.link || !canStream(state)) return undefined;
	const yes = namedOnStream(state);
	const personOf = (member: RoomMember | undefined): { person?: StreamedPerson } =>
		member && yes.has(member.memberId)
			? {
					person: {
						speaker: member.memberId,
						...picked(member, ['name', 'picture', 'avatar', 'frame'])
					}
				}
			: {};
	const view = {
		type: 'stream-view' as const,
		layout: state.link.layout,
		call: carriesPeople(voice),
		asleep: townAsleep(room, voice)
	};
	const openTable = streamedTable(room);
	if (openTable)
		return {
			...view,
			seats: tablePeople(room).map((member, i) => ({
				seatId: tableSeatId(openTable, member.memberId),
				number: i + 1,
				dead: false,
				...personOf(member)
			})),
			table: title ? { name: title } : {}
		};
	const party = partySeats(room);
	if (party && room.party) {
		const { table } = partyHostView(room, now) ?? {};
		const seats: StreamSeat[] = [];
		for (const [memberId, { seat }] of party) {
			if (seat === undefined) continue;
			seats.push({
				seatId: String(seat),
				number: seat + 1,
				dead: isDead(table, seat),
				...personOf(room.members.find((m) => m.memberId === memberId))
			});
		}
		return {
			...view,
			seats: seats.sort((a, b) => a.number - b.number),
			party: picked(room.party, ['kind', 'file']),
			...(isElection(table) && { election: picked(table, ELECTION_PARTS) })
		};
	}
	const table = room.public;
	const vote = nominationVoteView(room);
	return {
		...view,
		seats: (table?.seats ?? []).map((seat) => ({
			seatId: seat.seatId,
			number: seat.seatNumber,
			...picked(seat, ['dead', 'ghostVote', 'votes', 'traveller', 'revealed', 'notInPlay']),
			...personOf(room.members.find((m) => m.seatId === seat.seatId))
		})),
		storyteller: yes.has(STORYTELLER)
			? {
					person: {
						speaker: STORYTELLER,
						...(table?.storytellerName && { name: table.storytellerName }),
						...picked(table?.storyteller ?? {}, ['picture', 'avatar', 'frame'])
					}
				}
			: {},
		...(title && { script: title }),
		...(table && { board: picked(table, BOARD_PARTS) }),
		...(vote && { vote })
	};
}

const isDead = (table: unknown, seat: number): boolean =>
	(table as { dead?: unknown[] } | undefined)?.dead?.[seat] === true;

const isElection = (table: unknown): table is TableView =>
	typeof table === 'object' && table !== null && 'enacted' in table && 'quests' in table;
