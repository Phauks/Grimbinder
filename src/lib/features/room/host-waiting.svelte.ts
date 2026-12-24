/**
 * The waiting room on the device that runs the room (core/sync/room-waiting.ts; Trevor,
 * 2026-12-23): who waits, letting them in or turning them away, and stepping into it. The room
 * says who waits after every change and on every connect.
 */
import type { LobbyPerson } from '#lib/core/sync/room-lobby.ts';
import type { ClientMessage, ServerMessage } from '#lib/core/sync/room-protocol.ts';
import type { RoomSocket, VoiceListener } from './room-socket.svelte.ts';

type WaitingMessage = Extract<ServerMessage, { type: 'waiting' | 'waiting-voice' }>;

export class HostWaiting {
	/** New people wait until they are let in. */
	on = $state(false);
	/** Who waits now, first come first. */
	people = $state.raw<readonly LobbyPerson[]>([]);
	/** The Storyteller is in the waiting room, on this device. */
	inside = $state(false);
	#listener: VoiceListener | undefined;
	readonly #send: (message: ClientMessage) => boolean;

	constructor(send: (message: ClientMessage) => boolean) {
		this.#send = send;
	}

	/** Turns it on or off; turning it off lets in everyone waiting. */
	set(on: boolean): void {
		if (this.#send({ type: 'waiting-room', on })) this.on = on;
	}

	letIn(memberId: string): void {
		this.#send({ type: 'waiting-let-in', memberId });
	}

	letEveryoneIn(): void {
		this.#send({ type: 'waiting-let-in' });
	}

	/** They may ask again. */
	turnAway(memberId: string): void {
		this.#send({ type: 'waiting-turn-away', memberId });
	}

	/** They may not ask again until they are unblocked or a new game starts. */
	block(memberId: string): void {
		this.#send({ type: 'waiting-block', memberId });
	}

	/** Steps into the waiting room, or back out of it. */
	enter(on: boolean): void {
		if (this.inside === on) return;
		this.inside = on;
		this.#send({ type: 'waiting-enter', on });
	}

	/** The room's socket as the waiting room's call rides it, apart from the room's own call. */
	readonly voiceSocket: Pick<RoomSocket, 'send' | 'listenForVoice'> = {
		send: (message) => this.#send({ type: 'waiting-voice', message }),
		listenForVoice: (listener) => {
			this.#listener = listener;
			listener.opened();
			return () => {
				if (this.#listener === listener) this.#listener = undefined;
			};
		}
	};

	/** Whether `message` was the waiting room's. */
	receive(message: ServerMessage): message is WaitingMessage {
		if (message.type === 'waiting-voice') this.#listener?.receive(message.message as ServerMessage);
		else if (message.type === 'waiting') {
			this.on = message.on;
			this.people = message.people;
			// Nothing to be in once it is off.
			if (!message.on) this.enter(false);
		} else return false;
		return true;
	}

	/** On every (re)connect: the room forgot where this device was. */
	opened(): void {
		if (this.inside) this.#send({ type: 'waiting-enter', on: true });
		this.#listener?.opened();
	}

	clear(): void {
		this.#listener?.stopping?.();
		this.on = this.inside = false;
		this.people = [];
	}
}
