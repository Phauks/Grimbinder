/**
 * Watches how this device's connection holds up in the call, and goes without pictures while it
 * is too slow for them, so voices stay on time (Trevor's test on a slow network, 2026-12-23).
 * What to go without, and when it comes back, is decided in core/sync/call-quality.ts.
 */
import {
	newHealth,
	nextHealth,
	latencyOf,
	readCounts,
	reconnected,
	SAMPLE_MS,
	sampleOf,
	type CallCounts,
	type Saving,
	type StatsEntry
} from '#lib/core/sync/call-quality.ts';
import type { VoiceClientMessage } from '#lib/core/sync/room-voice-protocol.ts';
import { t } from '#lib/i18n/locale.svelte.ts';
import { toast } from '#lib/ui/primitives/toaster.ts';

/** What it needs of the call (VoiceCall). */
export interface WatchedCall {
	connection(): Pick<RTCPeerConnection, 'getStats'> | undefined;
	/** What is being sent or received now that could go. */
	using(): readonly Saving[];
	/** This device's camera goes off for now, or comes back. */
	camera(on: boolean): void;
	/** Everyone else's cameras stop coming here for now, or come again. */
	others(on: boolean): void;
	tell(message: VoiceClientMessage): void;
}

export class CallWatch {
	health = $state.raw(newHealth(0));
	/** About how late people hear each other now, in ms; none until it has looked twice. */
	latency = $state<number>();
	readonly #call: WatchedCall;
	#timer: ReturnType<typeof setInterval> | undefined;
	#before: CallCounts | undefined;
	/** Turned back on by the person while it was off for this: theirs to decide from then on. */
	#kept: readonly Saving[] = [];

	constructor(call: WatchedCall) {
		this.#call = call;
	}

	/** In the call, on a new connection: the room knows nothing of the last one. */
	joined(): void {
		this.#before = undefined;
		this.health = reconnected(this.health, Date.now());
		if (this.health.slow) this.#call.tell({ type: 'voice-slow', on: true });
		clearInterval(this.#timer);
		this.#timer = setInterval(() => void this.look(Date.now()), SAMPLE_MS);
	}

	/** Out of the call: the next one starts with everything. */
	left(): void {
		clearInterval(this.#timer);
		this.#timer = undefined;
		this.#kept = [];
		this.latency = undefined;
		if (this.health.saving.includes('others')) this.#call.others(true);
		this.health = newHealth(0);
	}

	/** The person turned their camera on themselves, so it stays on however slow it gets. */
	cameraChosen(): void {
		const { saving } = this.health;
		if (!saving.includes('camera')) return;
		this.#kept = ['camera'];
		this.health = { ...this.health, saving: saving.filter((one) => one !== 'camera') };
	}

	/** Reads the connection's counts and acts on them. */
	async look(now: number): Promise<void> {
		const connection = this.#call.connection();
		if (!connection) return;
		const counts = readCounts((await connection.getStats()).values() as Iterable<StatsEntry>);
		// Joined again, or left, while the browser counted.
		if (connection !== this.#call.connection() || !this.#timer) return;
		const before = this.#before;
		this.#before = counts;
		if (!before) return;
		const sample = sampleOf(counts, before);
		this.latency = latencyOf(sample);
		const using = this.#call.using().filter((one) => !this.#kept.includes(one));
		const last = this.health;
		this.health = nextHealth(last, sample, using, now);
		const { saving, slow } = this.health;
		if (slow !== last.slow) this.#call.tell({ type: 'voice-slow', on: slow });
		for (const one of saving) if (!last.saving.includes(one)) this.#turn(one, false);
		for (const one of last.saving) if (!saving.includes(one)) this.#turn(one, true);
	}

	#turn(one: Saving, on: boolean): void {
		// The large picture stops by itself: the room asks a slow device for none.
		if (one === 'large') return;
		this.#call[one](on);
		if (!on) toast(t('voice.slow.title'), t(`voice.slow.${one}`), 8000);
	}
}
