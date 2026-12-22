/**
 * How loud each person in the call is on this device (Trevor, 2026-12-22, picked "One list for
 * everyone"): 1 is as they send it, 0 mutes them here, up to twice as loud. Kept in this
 * browser for the room it was set in, as people have new ids in the next, and never sent: only
 * this device hears the difference, and nobody is told.
 */
import { readParsed, writeStored } from '#lib/ui/stored.ts';

const KEY = 'grim-games:call-volumes:v1';

/** The loudest a person can be made here: twice what they send. */
export const LOUDEST = 2;

interface Stored {
	/** The room the volumes are for. */
	room: string;
	/** By speaker id; anyone not here is at 1. */
	volumes: Record<string, number>;
}

/** `volume` within what the list offers. */
function within(volume: number): number {
	return Math.min(LOUDEST, Math.max(0, volume));
}

function parse(raw: unknown): Stored {
	const { room, volumes } = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
	if (typeof room !== 'string' || !volumes || typeof volumes !== 'object')
		return { room: '', volumes: {} };
	return {
		room,
		volumes: Object.fromEntries(
			Object.entries(volumes).flatMap(([id, volume]) =>
				typeof volume === 'number' && Number.isFinite(volume) ? [[id, within(volume)]] : []
			)
		)
	};
}

export class CallVolumes {
	readonly #room: string;
	#volumes = $state<Record<string, number>>({});

	/** The volumes set on this device in the room with code `room`. */
	constructor(room: string) {
		this.#room = room;
		const stored = readParsed(KEY, parse);
		if (stored.room === room) this.#volumes = stored.volumes;
	}

	of(speaker: string): number {
		return this.#volumes[speaker] ?? 1;
	}

	set(speaker: string, volume: number): void {
		this.#volumes = { ...this.#volumes, [speaker]: within(volume) };
		writeStored(KEY, { room: this.#room, volumes: this.#volumes } satisfies Stored);
	}
}
