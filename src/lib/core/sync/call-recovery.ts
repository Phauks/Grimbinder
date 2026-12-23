/**
 * Keeping a phone in the room's voice and video call (online play, see room-voice.ts) when its
 * network changes or it sleeps. Pure decisions; features/voice/call-keeper.svelte.ts listens
 * to the browser and acts on them.
 *
 * A dropped call is never patched up in place: the phone joins again with a new SFU session.
 * Cloudflare advises exactly that ("Upon detecting connectivity issues, automatically attempting
 * to reconnect and establish a new session is advised", developers.cloudflare.com/realtime/sfu/
 * limits/), and its documentation says nothing of ICE restarts. The room also forgets a phone's
 * session as soon as its socket closes (worker/room-voice.ts voiceSocketGone), so a phone whose
 * socket came back has to join again for anyone to hear it.
 */

/**
 * What the phone saw:
 * - `socket-back`: the room's socket opened again after closing (sleep, network change).
 * - `connection`: its connection to the SFU changed state (RTCPeerConnectionState).
 * - `network`: the browser says the network changed or came back (`online`, Network Information).
 * - `shown`: the app came back on screen after being hidden.
 * - `connection-full`: too many tracks have come and gone on it (`FULL_OFFER`).
 * - `grace-over`: the wait after `disconnected` or `network` ran out.
 */
export type CallSignal =
	| { type: 'socket-back' }
	| { type: 'connection'; state: RTCPeerConnectionStateName }
	| { type: 'network' }
	| { type: 'shown' }
	| { type: 'connection-full' }
	| { type: 'grace-over' };

/** RTCPeerConnection.connectionState, named here so core needs no DOM types. */
export type RTCPeerConnectionStateName =
	'new' | 'connecting' | 'connected' | 'disconnected' | 'failed' | 'closed';

/** The phone's place in the call, as far as recovery cares. */
export interface CallCondition {
	/** The person asked to be in the call (joined, and hasn't left). */
	wanted: boolean;
	/** The connection's state now, or `undefined` when there is none. */
	connection: RTCPeerConnectionStateName | undefined;
	/** The browser thinks it is online (`navigator.onLine`). */
	online: boolean;
}

/**
 * What to do:
 * - `rejoin`: join again now, with a new session (keeping the microphone and camera).
 * - `wait`: give the connection `GRACE_MS` to come back by itself, then check again.
 * - `check-media`: make sure the microphone and camera still give sound and picture.
 * - `settled`: it is connected again: forget earlier attempts.
 * - `none`: nothing to do.
 */
export type CallAction = 'rejoin' | 'wait' | 'check-media' | 'settled' | 'none';

/**
 * How long a connection that went `disconnected` gets to come back by itself. Browsers call a
 * connection `disconnected` after a few seconds without answers and often recover from a short
 * blip; `failed` comes much later (RTCPeerConnection connectionState, w3.org/TR/webrtc).
 */
export const GRACE_MS = 4000;

/**
 * A join that hasn't connected after this long is given up and tried again: its answer may have
 * been lost with a socket that dropped mid-join.
 */
export const JOIN_TIMEOUT_MS = 15_000;

/** Joins again wait longer each time, up to this, while the phone stays offline or failing. */
export const MAX_REJOIN_DELAY_MS = 15_000;

/** The wait before rejoin attempt `attempt` (0 first): at once, then 1, 2, 4, 8 and 15 seconds. */
export function rejoinDelay(attempt: number): number {
	if (attempt <= 0) return 0;
	return Math.min(MAX_REJOIN_DELAY_MS, 1000 * 2 ** (attempt - 1));
}

/** What the phone should do about `signal`, given where it stands. */
export function recover(signal: CallSignal, now: CallCondition): CallAction {
	if (!now.wanted) return 'none';
	switch (signal.type) {
		case 'connection-full':
			return 'rejoin';
		case 'socket-back':
			// The room dropped this phone's session when the socket closed.
			return 'rejoin';
		case 'connection':
			switch (signal.state) {
				case 'connected':
					return 'settled';
				case 'disconnected':
					return 'wait';
				case 'failed':
					return now.online ? 'rejoin' : 'wait';
				default:
					return 'none';
			}
		case 'network':
			// A new network often keeps the socket and connection for a moment, then they fail.
			return now.connection === 'connected' ? 'wait' : 'none';
		case 'shown':
			// iOS stops the microphone while the app is hidden (WebKit bugs 226620, 208516).
			return 'check-media';
		case 'grace-over':
			if (now.connection === 'connected') return 'none';
			return now.online ? 'rejoin' : 'wait';
	}
}

/** A microphone or camera that lasts this long works; one that stops sooner is failing. */
const LASTED_MS = 5000;

/** How many times in a row one that stops at once is opened again. */
const QUICK_STOPS = 3;

/**
 * How many times in a row the system has stopped this microphone or camera at once, now that one
 * open for `openMs` stopped. A headset switched off stops it once; a failing driver stops every
 * one it opens, and was opened again without end (45 times a second, measured 2026-12-23).
 */
export function quickStops(before: number, openMs: number): number {
	return openMs < LASTED_MS ? before + 1 : 0;
}

/** Whether to open it again after `stops` quick stops in a row. */
export function opensAgain(stops: number): boolean {
	return stops <= QUICK_STOPS;
}
