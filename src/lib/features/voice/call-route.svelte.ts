/**
 * What carries this device's call: our servers, or the Storyteller's own computer (plan M197).
 * There, that computer sees each device's internet address, so a player's device connects only
 * once they said yes in that room (CallOnHost), and hides the address if they want that.
 */
import type { CallComputer, VoiceServerMessage } from '#lib/core/sync/room-voice-protocol.ts';
import { readStored, writeStored } from '#lib/ui/stored.ts';
import { CallLock } from './call-lock.ts';

interface Choice {
	code: string | undefined;
	/** The computer they agreed to (`CallComputer`): another person's asks for itself. */
	computer: string | undefined;
	/** Their call goes through our relay, so the Storyteller's computer sees only its address. */
	hide: boolean;
}

const KEY = 'grim-games:call-on-host:v2';

/** The last room this person agreed to it in: another room asks for itself. */
let chosen = $state.raw(readStored<Choice>(KEY));

export class CallRoute {
	/** The Storyteller's own computer carries the call. */
	onHost = $state(false);
	/** Locks what this device sends while it does. */
	lock: CallLock | undefined;
	#servers = $state.raw<RTCIceServer[]>([]);
	readonly #code: string | undefined;
	#computer = $state.raw<CallComputer>();
	/** Whether this device runs the room: a computer that isn't lent is its own person's. */
	readonly #runsRoom: () => boolean;

	constructor(code: string | undefined, runsRoom: () => boolean) {
		this.#code = code;
		this.#runsRoom = runsRoom;
	}

	/** The room says where to connect now. */
	take({ iceServers, locked, computer }: Extract<VoiceServerMessage, { type: 'voice-ice' }>): void {
		this.#servers = iceServers;
		this.lock?.stop();
		this.lock = locked && CallLock.here ? new CallLock() : undefined;
		this.onHost = locked === true;
		this.#computer = computer;
	}

	/** The room has said where to connect. */
	get known(): boolean {
		return this.#servers.length > 0;
	}

	/** There is a relay of ours to hide the address behind. */
	get canHide(): boolean {
		return this.#servers.some(({ urls }) => [urls].flat().some((url) => /^turns?:/.test(url)));
	}

	/** It is the computer of someone who ran the room before, and no longer does. */
	get lent(): boolean {
		return this.#computer?.lent === true;
	}

	/** They agreed to this computer in this room. */
	get #agreed(): boolean {
		if (chosen?.code !== this.#code) return false;
		return !!chosen && chosen.computer === this.#computer?.id;
	}

	/** They chose to hide their address in this room, from this computer or the one before it. */
	get hides(): boolean {
		return chosen?.code === this.#code && chosen?.hide === true;
	}

	/** The computer is the person's here, who isn't asked about it. */
	get #isOwn(): boolean {
		return this.#runsRoom() && !this.lent;
	}

	/** This person hasn't agreed yet, or can't have their address hidden as they wanted. */
	get asks(): boolean {
		if (!this.onHost || this.#isOwn) return false;
		return !this.#agreed || (this.hides && !this.canHide);
	}

	agree(hide: boolean): void {
		chosen = { code: this.#code, computer: this.#computer?.id, hide };
		writeStored(KEY, chosen);
	}

	/** It goes through our relay now, as this person wanted. */
	get #hidden(): boolean {
		return this.onHost && this.hides && (this.#agreed || !this.#isOwn);
	}

	/** What the room hears of it as this device joins (`voice-join`). */
	get joins(): { locked?: true; hidden?: true } {
		return { ...(this.lock && { locked: true }), ...(this.#hidden && { hidden: true }) };
	}

	/** How this device connects. */
	get connection(): RTCConfiguration {
		return {
			iceServers: this.#servers,
			bundlePolicy: 'max-bundle',
			...(this.#hidden && { iceTransportPolicy: 'relay' })
		};
	}
}
