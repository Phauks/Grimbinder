import type { ClientMessage } from '#lib/core/sync/room-protocol.ts';
import { ROOM_PROTOCOL } from '#lib/core/sync/room-version.ts';
import { RoomSocket } from './room-socket.svelte.ts';

/** How long this waits for a room before giving up. */
const WAIT_MS = 8000;

/**
 * Says hello to room `code` for one message, from a screen with no connection to it. Resolves
 * false when the room couldn't be reached. One that turns this device away has nothing to hear.
 */
export function sayToRoom(
	code: string,
	who: Pick<Extract<ClientMessage, { type: 'hello' }>, 'role' | 'key' | 'host'>,
	message: ClientMessage
): Promise<boolean> {
	return new Promise((resolve) => {
		let socket: RoomSocket | undefined = undefined;
		const done = (said: boolean) => {
			clearTimeout(timer);
			socket?.stop();
			resolve(said);
		};
		const timer = setTimeout(() => done(false), WAIT_MS);
		socket = new RoomSocket(
			code,
			{ type: 'hello', protocol: ROOM_PROTOCOL, ...who },
			(heard) => {
				if (heard.type === 'refused' || heard.type === 'closed') done(true);
			},
			() => done(!!socket?.send(message))
		);
	});
}
