/**
 * Where this room's call can run and runs now, and this person's own computer among the ones
 * offered (Trevor, 2026-12-26: "Control should inevitably be on the users side. And should be
 * changeable at any time"). `VoiceCall` holds it; Servers shows it.
 */
import type { CallServers } from '#lib/core/sync/call-computers.ts';
import type { VoiceClientMessage } from '#lib/core/sync/room-voice-protocol.ts';
import { ensureAdult } from '#lib/features/account/adult-check.svelte.ts';
import {
	forgetOffer,
	offerKey,
	openProgram,
	programHere,
	stopCarrying
} from '#lib/features/call-host/program-here.svelte.ts';
import { ownHostKey } from '#lib/features/room/host-storage.ts';
import { deviceKey } from '#lib/features/room/room-memory.svelte.ts';

/** A program that hasn't reached the room this long after its link isn't on this computer. */
const OPEN_MS = 20_000;
/** Our own app asks the person first, so they get this long. */
const ANSWER_MS = 120_000;
/** A pick shows as picked this long at most while the room says where the call is. */
const PICK_MS = 2000;

interface Room {
	code: string | undefined;
	/** They are in the call as whoever runs the room, so its key is theirs. */
	host: boolean;
	/** As this person, and as whoever runs the room: two sockets for a player who hosts. */
	send: (message: VoiceClientMessage) => unknown;
	control: (message: VoiceClientMessage) => unknown;
}

export class CallServersHere {
	now = $state.raw<CallServers>({ computers: [] });
	/** The room has Pro (core/sync/room-pro.ts), so our servers carry HD too. */
	paid = $state(false);
	/** This person offered their computer, and its program hasn't reached the room yet. */
	offering = $state(false);
	/** They picked their own computer just now, which is their yes. */
	#own: string | undefined;
	/** The program's key was shown to the room, for a computer offered as someone else. */
	#shown = false;
	#told: (() => void)[] = [];
	readonly #room: Room;

	constructor(room: Room) {
		this.#room = room;
	}

	receive(now: CallServers): void {
		this.now = now;
		for (const told of this.#told.splice(0)) told();
		const { mine, asked, computers } = now;
		if (mine) {
			this.offering = false;
			programHere.got();
		}
		if (asked && asked === this.#own) {
			this.#own = undefined;
			this.#room.send({ type: 'voice-server-answer', yes: true });
		}
		// Nobody in the room has it: it may be this person's, from when they ran the room.
		const key = offerKey(this.#room.code);
		if (key && !mine && !this.#shown && computers.some(({ by }) => by === undefined)) {
			this.#shown = true;
			this.#room.send({ type: 'voice-computer', key });
		}
	}

	/** The Storyteller wants the call on this person's computer, who hasn't answered yet. */
	get asksMine(): boolean {
		const { asked, mine } = this.now;
		return asked !== undefined && asked === mine?.id && asked !== this.#own;
	}

	/** Agreeing needs the same yes to being an adult as offering did. */
	async answer(yes: boolean): Promise<void> {
		const agreed = yes && (await ensureAdult('call-host'));
		this.#room.send({ type: 'voice-server-answer', yes: agreed });
	}

	/** Whoever runs the room picks a computer, or our servers with none; settles once it is told. */
	pick(computer?: string): Promise<void> {
		this.#own = computer === this.now.mine?.id ? computer : undefined;
		this.#room.control({ type: 'voice-server', ...(computer && { computer }) });
		return new Promise((settled) => {
			this.#told.push(settled);
			setTimeout(settled, PICK_MS);
		});
	}

	/** Offers this computer; false when nothing here took the call. */
	async offer(): Promise<boolean> {
		const { code, host } = this.#room;
		const own = host && code ? ownHostKey(code).host : code && deviceKey(code);
		if (!code || !own || this.offering || !(await ensureAdult('call-host'))) return true;
		this.offering = true;
		const asked = await openProgram(code, own).catch(() => false);
		const until = Date.now() + (programHere.asks ? ANSWER_MS : OPEN_MS);
		while (asked && this.offering && Date.now() < until)
			await new Promise((later) => setTimeout(later, 250));
		const failed = this.offering;
		this.offering = false;
		return !failed;
	}

	/** Takes this computer back; a call on it goes to our servers. */
	takeBack(): void {
		this.offering = false;
		this.#room.send({ type: 'voice-computer', off: true });
		forgetOffer();
		void stopCarrying();
	}
}
