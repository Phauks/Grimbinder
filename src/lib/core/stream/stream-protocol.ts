/**
 * Messages for streaming a game (stream-rules.ts), on the room's own WebSocket. Everyone in the
 * room is told whether it is streamed and by whom; the page itself (its hello has the role
 * `stream`) is told only its own view, and is sent sound and pictures with the call's messages.
 */
import type { ShownStream } from './stream-view.ts';
import { isStreamLayout, type StreamLayout } from './stream-rules.ts';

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
	/** This person's own choices: their voice and their camera on the stream. */
	| { type: 'stream-me'; voice: boolean; camera: boolean; adult: boolean };

/** To everyone in the room, only on a server that can stream. */
export interface StreamStatus {
	type: 'stream-status';
	/** Whoever runs the room allows this game to be streamed. */
	on: boolean;
	/** The game streams now: who streams it, by speaker id and name, since when. */
	live?: { by: string; name: string; at: number; layout: StreamLayout };
	/** This person's own yes to their voice and their camera on it. */
	me: { voice: boolean; camera: boolean };
}

/** To the page alone. */
export type StreamPageMessage =
	| ShownStream
	/** The link was replaced or the stream ended: the page shows nothing more. */
	| { type: 'stream-over' };

export type StreamServerMessage = StreamStatus | StreamPageMessage;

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
		case 'stream-me':
			return {
				type: m.type,
				voice: m.voice === true,
				camera: m.camera === true,
				adult: m.adult === true
			};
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
