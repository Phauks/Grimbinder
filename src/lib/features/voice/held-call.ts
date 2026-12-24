/**
 * This device's call, kept from one screen to the next. Each screen of a game follows the call
 * itself (game-call.svelte.ts), so without this every change of screen ended the call and joined
 * it again: a few seconds with nobody heard, each time (Trevor's test, 2026-12-23).
 *
 * One call for each room socket. The last screen to let go of it ends it a moment later, unless
 * the next screen has picked it up; meanwhile nothing the person says is sent, in case they left.
 */
import { VoiceCall, type VoiceSocket } from './voice-call.svelte.ts';

/** As long as the room's own socket waits for the next screen (room-connection.ts). */
export const LINGER_MS = 1000;

interface Held {
	call: VoiceCall;
	role: 'host' | 'player';
	users: number;
	timer?: ReturnType<typeof setTimeout>;
}

const calls = new Map<VoiceSocket, Held>();

/** The call of the room `socket` is open to: the one the last screen had, or a new one. */
export function holdCall(
	socket: VoiceSocket,
	role: 'host' | 'player',
	code: string | undefined,
	switches?: VoiceSocket,
	/** The waiting room's call: not the room's own, though someone let in keeps their socket. */
	waitingRoom = false
): VoiceCall {
	let held = calls.get(socket);
	const same = held?.role === role && held.call.code === code;
	if (held && !(same && held.call.waitingRoom === waitingRoom)) {
		end(socket, held);
		held = undefined;
	}
	if (!held) {
		const call = new VoiceCall(socket, role, code, switches);
		call.waitingRoom = waitingRoom;
		held = { call, role, users: 0 };
		calls.set(socket, held);
		call.onStop = () => forget(socket, call);
	}
	clearTimeout(held.timer);
	held.users++;
	held.call.resume(switches);
	return held.call;
}

/** A screen is done with `call`; whether no other screen has it now. */
export function letGoOfCall(call: VoiceCall): boolean {
	const found = [...calls].find(([, held]) => held.call === call);
	if (!found) return true;
	const [socket, held] = found;
	if (--held.users > 0) return false;
	call.pause();
	held.timer = setTimeout(() => end(socket, held), LINGER_MS);
	return true;
}

function end(socket: VoiceSocket, held: Held): void {
	forget(socket, held.call);
	held.call.stop();
}

function forget(socket: VoiceSocket, call: VoiceCall): void {
	const held = calls.get(socket);
	if (held?.call !== call) return;
	clearTimeout(held.timer);
	calls.delete(socket);
}
