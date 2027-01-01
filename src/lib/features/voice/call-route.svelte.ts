/**
 * What carries this device's call: our servers, or someone's own computer (plan M197). There,
 * that computer sees each device's internet address, so a device connects to another person's
 * only once its own person said yes to it in that room (CallOnHost). Our servers show nobody an
 * address, so there is nothing to choose about it (Trevor, 2026-12-31: "If through our servers,
 * on, if not, off").
 */
import { isStoryteller } from '#lib/core/sync/room-voice.ts';
import type { CallComputer, VoiceServerMessage } from '#lib/core/sync/room-voice-protocol.ts';
import { readStored, writeStored } from '#lib/ui/stored.ts';
import { CallLock } from './call-lock.ts';

interface Choice {
	code: string | undefined;
	/** The computers they agreed to there (`#asked`): each other person's asks for itself. */
	computers: string[];
}

const KEY = 'grim-games:call-on-host:v4';

/** The last room this person chose it in: another room asks for itself. */
let chosen = $state.raw(readStored<Choice>(KEY));

export class CallRoute {
	/** Someone's own computer carries the call. */
	onHost = $state(false);
	/** Locks what this device sends while it does. */
	lock: CallLock | undefined;
	#servers = $state.raw<RTCIceServer[]>([]);
	readonly #code: string | undefined;
	/** Whose computer that is. */
	computer = $state.raw<CallComputer>();

	constructor(code: string | undefined) {
		this.#code = code;
	}

	/** The room says where to connect now. */
	take({ iceServers, locked, computer }: Extract<VoiceServerMessage, { type: 'voice-ice' }>): void {
		this.#servers = iceServers;
		this.lock?.stop();
		this.lock = locked && CallLock.here ? new CallLock() : undefined;
		this.onHost = locked === true;
		this.computer = computer;
	}

	/** The room has said where to connect. */
	get known(): boolean {
		return this.#servers.length > 0;
	}

	get #here(): Choice {
		return chosen?.code === this.#code && chosen ? chosen : { code: this.#code, computers: [] };
	}

	/**
	 * What a yes is to: this computer, as the Storyteller's or as a player's, who could learn who
	 * talks in private. So a yes to the first doesn't count once it is a player's.
	 */
	get #asked(): string | undefined {
		if (!this.computer) return undefined;
		return isStoryteller(this.computer.by) ? `${this.computer.id} runs` : this.computer.id;
	}

	/** They agreed to this computer in this room. */
	get #agreed(): boolean {
		const { computers } = this.#here;
		return [this.#asked, this.computer?.id].some((one) => !!one && computers.includes(one));
	}

	/** This person hasn't agreed yet. */
	get asks(): boolean {
		return this.onHost && !this.computer?.mine && !this.#agreed;
	}

	/** Yes to the computer that carries the call now. */
	agree(): void {
		const id = this.#asked;
		if (!id || this.#agreed) return;
		chosen = { ...this.#here, computers: [...this.#here.computers, id] };
		writeStored(KEY, chosen);
	}

	/** What the room hears of it as this device joins (`voice-join`). */
	get joins(): { locked?: true } {
		return this.lock ? { locked: true } : {};
	}

	/** How this device connects. */
	get connection(): RTCConfiguration {
		return { iceServers: this.#servers, bundlePolicy: 'max-bundle' };
	}
}
