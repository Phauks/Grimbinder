/**
 * What carries this device's call: our servers, or someone's own computer (plan M197). There,
 * that computer sees each device's internet address, so a device connects to another person's
 * only once its own person said yes to it in that room (CallOnHost). They can hide the address
 * or show it again at any time (Servers).
 */
import { hasRelay } from '#lib/core/sync/call-host.ts';
import { STORYTELLER } from '#lib/core/sync/room-voice.ts';
import type { CallComputer, VoiceServerMessage } from '#lib/core/sync/room-voice-protocol.ts';
import { readStored, writeStored } from '#lib/ui/stored.ts';
import { CallLock } from './call-lock.ts';

interface Choice {
	code: string | undefined;
	/** The computers they agreed to there (`#asked`): each other person's asks for itself. */
	computers: string[];
	/** Their call goes through our relay, so that computer sees only the relay's address. */
	hide: boolean;
}

const KEY = 'grim-games:call-on-host:v3';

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

	/** There is a relay of ours to hide the address behind. */
	get canHide(): boolean {
		return hasRelay(this.#servers);
	}

	get #here(): Choice {
		return chosen?.code === this.#code && chosen
			? chosen
			: { code: this.#code, computers: [], hide: false };
	}

	/**
	 * What a yes is to: this computer, as the Storyteller's or as a player's, who could learn who
	 * talks in private. So a yes to the first doesn't count once it is a player's.
	 */
	get #asked(): string | undefined {
		if (!this.computer) return undefined;
		return this.computer.by === STORYTELLER ? `${this.computer.id} runs` : this.computer.id;
	}

	/** They agreed to this computer in this room. */
	get #agreed(): boolean {
		const { computers } = this.#here;
		return [this.#asked, this.computer?.id].some((one) => !!one && computers.includes(one));
	}

	/** They chose to hide their address in this room, whoever's computer it is. */
	get hides(): boolean {
		return this.#here.hide;
	}

	/** This person hasn't agreed yet, or can't have their address hidden as they wanted. */
	get asks(): boolean {
		if (!this.onHost || this.computer?.mine) return false;
		return !this.#agreed || (this.hides && !this.canHide);
	}

	#choose(choice: Partial<Choice>): void {
		chosen = { ...this.#here, ...choice };
		writeStored(KEY, chosen);
	}

	/** Yes to the computer that carries the call now. */
	agree(hide: boolean): void {
		const { computers } = this.#here;
		const id = this.#asked;
		this.#choose({ hide, computers: id && !this.#agreed ? [...computers, id] : computers });
	}

	/** Hides the address or shows it; whether this device has to connect again for it. */
	hide(hide: boolean): boolean {
		const before = this.#hidden;
		this.#choose({ hide });
		return before !== this.#hidden;
	}

	/** It goes through our relay now, as this person wanted. */
	get #hidden(): boolean {
		return this.onHost && this.hides && !this.computer?.mine;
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
