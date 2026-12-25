import { sha256Hex } from '#lib/core/codes/hash.ts';
import { streamPath } from '#lib/core/stream/stream-protocol.ts';
import type { StreamLayout } from '#lib/core/stream/stream-rules.ts';
import { ensureAdult } from '#lib/features/account/adult-check.svelte.ts';
import { randomKey } from '#lib/features/room/room-socket.svelte.ts';
import { preferences } from '#lib/ui/preferences.svelte.ts';
import { readParsed, writeStored } from '#lib/ui/stored.ts';
import type { VoiceCall } from '../voice-call.svelte.ts';

const STORE_KEY = 'grim-games:stream-link:v1';

/**
 * The link this device last made. Only this device has it: the room keeps the hash of its
 * secret, so a link that is lost is replaced, never shown again.
 */
interface OwnLink {
	code: string;
	secret: string;
	hash: string;
}

const isHex = (raw: unknown): raw is string =>
	typeof raw === 'string' && /^[0-9a-f]{64}$/.test(raw);

function keptLink(): OwnLink | undefined {
	return readParsed(STORE_KEY, (raw) => {
		const { code, secret, hash } = (raw ?? {}) as Record<string, unknown>;
		return typeof code === 'string' && isHex(secret) && isHex(hash)
			? { code, secret, hash }
			: undefined;
	});
}

/** The address to add to OBS for the stream of `call`'s room, while this device made it. */
export function streamLink(call: VoiceCall | undefined): string | undefined {
	const kept = call?.stream?.live?.by === call?.you ? keptLink() : undefined;
	return kept && kept.code === call?.code
		? `${location.origin}${streamPath(kept.code, kept.secret)}`
		: undefined;
}

/**
 * Makes the stream's link, or a new one that stops the old, as someone who agreed to the rules
 * of streaming. They are asked if they are 18 or over; a no makes none (`false`). It hides codes
 * and messages on this device too (Streamer mode), as its own screen may be on the stream.
 */
export async function makeStream(call: VoiceCall, layout: StreamLayout): Promise<boolean> {
	if (!call.code || !(await ensureAdult('streaming'))) return false;
	const secret = randomKey();
	const hash = await sha256Hex(secret);
	writeStored(STORE_KEY, { code: call.code, secret, hash } satisfies OwnLink);
	call.streamOwn({ type: 'stream-start', hash, agreed: true, adult: true, layout });
	preferences.update({ streamerMode: true });
	return true;
}

export interface OwnStreamChange {
	voice?: boolean;
	camera?: boolean;
}

/**
 * Turns one of this person's own Stream switches. Turning one on first asks that they are 18 or
 * over; a no leaves both as they were (`false`). Turning one off never asks, and the room stops
 * it at once.
 */
export async function chooseOwnStream(call: VoiceCall, change: OwnStreamChange): Promise<boolean> {
	const me = call.stream?.me ?? { voice: false, camera: false };
	const next = { ...me, ...change };
	const turningOn = (next.voice && !me.voice) || (next.camera && !me.camera);
	if (turningOn && !(await ensureAdult('streaming'))) return false;
	call.streamOwn({ type: 'stream-me', ...next, adult: next.voice || next.camera });
	return true;
}
