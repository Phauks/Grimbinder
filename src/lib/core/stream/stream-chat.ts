/**
 * Chat's guesses on a streamed game (plan M227): the streamer's device counts them
 * (core/twitch/chat-guesses.ts) and tells the room the totals; the room shows them on the page.
 */
import { parsePlayersPhase } from '../rules/game-phase.ts';
import { countedHands, votesOfHands } from '../sync/room-nomination-vote.ts';
import { guessShares, type ChatTotals } from '../twitch/chat-guesses.ts';
import type { StreamGame } from './stream-protocol.ts';
import type { ShownStream } from './stream-view.ts';

/** When the guesses show: a player who opens the stream sees them, so the streamer chooses. */
export const CHAT_SHOWN = ['live', 'end'] as const;
export type ChatShown = (typeof CHAT_SHOWN)[number];

export interface StreamChat extends ChatTotals {
	when: ChatShown;
	/** What chat is asked, in the game's words: "Who is evil?" */
	title: string;
}

/** What the page shows of it: the shares only when the streamer shows them during the game. */
export interface ShownChat {
	title: string;
	voters: number;
	shares: Record<string, number>;
}

const MOST_SEATS = 40;
const LONGEST_TITLE = 60;
const isCount = (raw: unknown): raw is number =>
	Number.isInteger(raw) && (raw as number) >= 0 && (raw as number) <= 1_000_000;

export function parseStreamChat(raw: unknown): StreamChat | undefined {
	const { when, title, voters, seats } = (raw ?? {}) as Record<string, unknown>;
	if (!CHAT_SHOWN.includes(when as ChatShown) || !isCount(voters)) return undefined;
	if (typeof title !== 'string' || !title || title.length > LONGEST_TITLE) return undefined;
	if (typeof seats !== 'object' || seats === null) return undefined;
	const counts = Object.entries(seats);
	if (counts.length > MOST_SEATS || !counts.every(([, count]) => isCount(count))) return undefined;
	return { when: when as ChatShown, title, voters, seats: Object.fromEntries(counts) };
}

/** The game as the streamer's own device is told of it: no more than its page shows. */
export function streamGame(view: ShownStream): StreamGame {
	const { seats, board, vote, script, party, table } = view;
	const now = parsePlayersPhase(board?.now);
	return {
		type: 'stream-game',
		seats: seats
			.filter((seat) => !seat.notInPlay && seat.traveller === undefined)
			.map(({ seatId, number, dead, person }) => ({
				seatId,
				number,
				dead,
				...(person?.name && { name: person.name })
			})),
		...(now && { now }),
		...(board && { script: script ?? '' }),
		...(party && { party: party.file?.name ?? party.kind }),
		...(table && { party: table.name ?? '' }),
		...(vote && {
			vote: {
				nominee: vote.nominee,
				...(!vote.hidden && { votes: votesOfHands(vote, countedHands(vote)) }),
				...(vote.needed !== undefined && { needed: vote.needed })
			}
		})
	};
}

export function shownChat(chat: StreamChat, { seats }: StreamGame): ShownChat {
	const here = new Set(seats.map((seat) => seat.seatId));
	const shares = chat.when === 'live' ? guessShares(chat) : {};
	return {
		title: chat.title,
		voters: chat.voters,
		shares: Object.fromEntries(Object.entries(shares).filter(([seatId]) => here.has(seatId)))
	};
}
