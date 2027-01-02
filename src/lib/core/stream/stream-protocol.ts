/**
 * Messages for streaming a game (stream-rules.ts), on the room's own WebSocket. Everyone in the
 * room is told whether it is streamed and by whom; the page itself (its hello has the role
 * `stream`) is told only its own view, and is sent sound and pictures with the call's messages.
 */
import type { Alignment } from '../data/index.ts';
import type { PlayersPhase } from '../rules/game-phase.ts';
import type { ShownStream } from './stream-view.ts';
import { MAX_GAME_TOWNS } from '../sync/room-game-towns.ts';
import { parseStreamChat, type StreamChat } from './stream-chat.ts';
import type { StreamTableMessage } from './stream-table.ts';
import { isStreamLayout, type StreamLayout } from './stream-rules.ts';
import type { ChatSeat } from '../twitch/chat-guesses.ts';

/** What a device in the room may send. */
export type StreamClientMessage =
	/** Whoever runs the room allows streaming this game, or stops it. */
	| { type: 'stream-allow'; on: boolean }
	/**
	 * This person agreed to the rules of streaming and made a link, or a new one: only the hash
	 * of its secret is sent. `adult`: they said they are 18 or over.
	 */
	| { type: 'stream-start'; hash: string; agreed: boolean; adult: boolean; layout: StreamLayout }
	| { type: 'stream-end' }
	| { type: 'stream-layout'; layout: StreamLayout }
	/** The town the stream stays on, from 0; `null` for whichever its streamer is in. */
	| { type: 'stream-town'; town: number | null }
	/** This person's own choices: their voice and their camera on the stream. */
	| { type: 'stream-me'; voice: boolean; camera: boolean; adult: boolean }
	/** Chat's guesses so far, counted on the streamer's device; `null` stops showing them. */
	| { type: 'stream-chat'; chat: StreamChat | null };

/** To everyone in the room, only on a server that can stream. */
export interface StreamStatus {
	type: 'stream-status';
	/** Whoever runs the room allows this game to be streamed. */
	on: boolean;
	/** There is a game to stream: not in the Room before one, nor once it is over. */
	game: boolean;
	/** The game streams now: who streams it, by speaker id and name, since when. */
	live?: { by: string; name: string; at: number; layout: StreamLayout; town?: number };
	/** How many towns there are to show, in a room with several. */
	towns?: number;
	/** This person's own yes to their voice and their camera on it. */
	me: { voice: boolean; camera: boolean };
	/** The game is over, which is what ended its stream, and who won when that was said. */
	over?: { winner?: Alignment };
}

/** What the page shows of the game, for the streamer's own device to tell Twitch (features/twitch). */
export interface StreamGame {
	type: 'stream-game';
	/** Whom chat may name: everyone's number, and the names the page itself shows. */
	seats: (ChatSeat & { dead: boolean })[];
	now?: PlayersPhase;
	/** Its script's name, empty for one without; absent in a game played with none. */
	script?: string;
	/**
	 * The name of a game played without a board, empty for a table with none: nobody need hide in it,
	 * and it has no script.
	 */
	party?: string;
	/** The nomination being voted on; `votes` once hands are counted in front of everyone. */
	vote?: { nominee: string; votes?: number; needed?: number };
}

/** To a device in the room, as part of its call's messages. */
export type StreamNews = StreamStatus | StreamGame;

/** To the page alone. */
export type StreamPageMessage =
	| ShownStream
	| StreamTableMessage
	/** The link was replaced or the stream ended: the page shows nothing more. */
	| { type: 'stream-over' };

export type StreamServerMessage = StreamNews | StreamPageMessage;

const isHash = (raw: unknown): raw is string =>
	typeof raw === 'string' && /^[0-9a-f]{64}$/.test(raw);

/** A streaming message from a device, checked; `null` when it isn't one or is malformed. */
export function parseStreamMessage(raw: unknown): StreamClientMessage | null {
	if (typeof raw !== 'object' || raw === null) return null;
	const m = raw as Record<string, unknown>;
	switch (m.type) {
		case 'stream-allow':
			return typeof m.on === 'boolean' ? { type: m.type, on: m.on } : null;
		case 'stream-start':
			return isHash(m.hash) && isStreamLayout(m.layout)
				? {
						type: m.type,
						hash: m.hash,
						agreed: m.agreed === true,
						adult: m.adult === true,
						layout: m.layout
					}
				: null;
		case 'stream-end':
			return { type: m.type };
		case 'stream-layout':
			return isStreamLayout(m.layout) ? { type: m.type, layout: m.layout } : null;
		case 'stream-town': {
			const { town } = m;
			const isOne =
				Number.isInteger(town) && (town as number) >= 0 && (town as number) < MAX_GAME_TOWNS;
			return town === null || isOne ? { type: m.type, town: town as number | null } : null;
		}
		case 'stream-me':
			return {
				type: m.type,
				voice: m.voice === true,
				camera: m.camera === true,
				adult: m.adult === true
			};
		case 'stream-chat': {
			if (m.chat === null) return { type: m.type, chat: null };
			const chat = parseStreamChat(m.chat);
			return chat ? { type: m.type, chat } : null;
		}
		default:
			return null;
	}
}

/** The page's own address, after the site's: the code and the secret stay in the hash. */
export const streamPath = (code: string, secret: string): string => `/stream#${code}.${secret}`;

/** The room's code and the link's secret, from the address a page was opened at. */
export function parseStreamHash(hash: string): { code: string; secret: string } | undefined {
	const found = /^#?([0-9]{6})\.([0-9a-f]{64})$/.exec(hash);
	return found ? { code: found[1], secret: found[2] } : undefined;
}
