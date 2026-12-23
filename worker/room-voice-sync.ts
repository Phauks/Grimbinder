/**
 * Brings what the SFU sends each device in the call in line with what the room says it may
 * receive (room-voice.ts runs it, one step at a time per room).
 */
import type { VoiceMember, VoiceState } from '../src/lib/core/sync/room-voice.ts';
import { allowedTracks, type VoiceModeration } from '../src/lib/core/sync/room-voice-moderation.ts';
import type { VoiceServerMessage } from '../src/lib/core/sync/room-voice-protocol.ts';
import {
	canReceive,
	markEmpty,
	nextEmptyRetry,
	nextUnclosedRetry,
	noChanges,
	onlySending,
	pullChanges,
	replacedBy,
	shownBig,
	unclosedAgain,
	wantedTracks,
	type Publication,
	type Pull,
	type Retry,
	type Unseen
} from '../src/lib/core/sync/room-voice-pulls.ts';
import type { BudgetLevel } from '../src/lib/core/sync/voice-limits.ts';
import { SfuError, type CloseResult, type Sfu } from './realtime-sfu.ts';

/** What the room keeps of its SFU sessions, under one storage key so it changes all at once. */
export interface SfuState {
	/** Each speaker's session and published tracks. */
	pubs: Record<string, Publication>;
	/** What each speaker's device receives now. */
	pulls: Record<string, Pull[]>;
	/** Tracks offered to a device that hasn't answered yet. */
	pending: Record<string, Pull[]>;
	/** Devices whose tracks changed while they had an offer unanswered: looked at again after. */
	dirty: Record<string, true>;
	/** Devices the SFU still sends tracks it was asked to stop: when to ask again. */
	unclosed?: Record<string, Retry>;
	/** The one face each device shows big, by speaker id. */
	spotlight?: Record<string, string>;
	/** Faces each device can't see now, by speaker id (`voice-unseen`). */
	unseen?: Record<string, Unseen>;
	/** Speakers whose camera picture everyone shows mirrored (`voice-mirror`). */
	mirrored?: Record<string, true>;
	/** Speakers asked to send their large picture in HD (`voice-hd`). */
	hd?: Record<string, true>;
}

/** Who is synced, and what decides what they may receive. */
export interface SyncFor {
	speaker: string;
	voice: VoiceState;
	roster: VoiceMember[];
	/** The Storyteller's moderation (room-voice-moderation.ts), on top of who would hear whom. */
	mod: VoiceModeration | undefined;
	level: BudgetLevel;
}

/**
 * What the account's data this month allows of `wanted` (voice-limits.ts): everything, voice
 * only, or nothing.
 */
function affordable<T extends { speaker: string; track: string }>(
	wanted: T[],
	state: SfuState,
	level: BudgetLevel
): T[] {
	if (level === 'ok') return wanted;
	if (level === 'stop') return [];
	return wanted.filter(
		(want) =>
			state.pubs[want.speaker]?.tracks.find((track) => track.name === want.track)?.kind !== 'video'
	);
}

/** When to sync again on the room's own account: a track was empty, or one didn't stop. */
export function nextRetry(state: SfuState, now: number): number | undefined {
	const times = [
		nextEmptyRetry(state.pubs, now),
		nextUnclosedRetry(state.unclosed ?? {}, now)
	].filter((at) => at !== undefined);
	return times.length ? Math.min(...times) : undefined;
}

/**
 * Asks the SFU to stop sending `mids`. An answer that never came, or a refusal, stopped none;
 * a session the SFU has ended (410) sends nothing any more.
 */
async function stopSending(sfu: Sfu, sessionId: string, mids: string[]): Promise<CloseResult> {
	try {
		return await sfu.close(sessionId, mids);
	} catch (error) {
		const status = error instanceof SfuError ? error.status : undefined;
		// Not connected yet: nothing else can change on it either, and its `voice-connected` retries.
		if (status === 425) throw error;
		if (status === 410) return { closed: mids, failed: [] };
		console.error('voice close', String(error));
		return { closed: [], failed: mids };
	}
}

/**
 * Asks for HD from exactly those whose face someone shows big, while the game has `pro`: a phone
 * nobody enlarges is spared the work of making it.
 */
export function syncHd(
	state: SfuState,
	pro: boolean,
	tell: (speaker: string, message: VoiceServerMessage) => void
): void {
	const sent = [...Object.values(state.pulls), ...Object.values(state.pending)];
	const big = pro ? shownBig(sent) : new Set<string>();
	const hd: Record<string, true> = {};
	for (const speaker of Object.keys(state.pubs)) {
		const on = big.has(speaker);
		if (on) hd[speaker] = true;
		if (on !== (state.hd?.[speaker] ?? false)) tell(speaker, { type: 'voice-hd', on });
	}
	state.hd = hd;
}

/**
 * Brings one device's received tracks up to date: closes what it may no longer receive at
 * once, and offers what it now may. Skipped (and marked) while it owes an answer. A track the
 * SFU didn't stop stays on the device's list, so every sync asks again until it has.
 */
export async function syncOne(
	sfu: Sfu,
	state: SfuState,
	{ speaker, voice, roster, mod, level }: SyncFor,
	tell: (message: VoiceServerMessage) => void
): Promise<void> {
	const pub = state.pubs[speaker];
	if (!pub) return;
	if (state.pending[speaker]) {
		state.dirty[speaker] = true;
		return;
	}
	const have = state.pulls[speaker] ?? [];
	// Its `voice-connected` brings it back here once its connection is up.
	if (!canReceive(pub, have)) return;
	const wanted = allowedTracks(
		mod,
		state.pubs,
		speaker,
		affordable(
			wantedTracks(
				voice,
				roster,
				state.pubs,
				speaker,
				state.spotlight?.[speaker],
				state.unseen?.[speaker]
			),
			state,
			level
		)
	);
	const changes = onlySending(pullChanges(have, wanted), state.pubs, Date.now());
	if (!changes.close.length) delete state.unclosed?.[speaker];
	if (noChanges(changes)) return;
	if (changes.close.length) {
		const { closed, failed } = await stopSending(
			sfu,
			pub.sessionId,
			changes.close.map((pull) => pull.mid)
		);
		if (failed.length)
			state.unclosed = {
				...state.unclosed,
				[speaker]: unclosedAgain(state.unclosed?.[speaker], Date.now())
			};
		else delete state.unclosed?.[speaker];
		if (closed.length) {
			state.pulls[speaker] = have.filter((pull) => !closed.includes(pull.mid));
			tell({ type: 'voice-closed', mids: closed });
		}
	}
	if (changes.add.length) {
		const result = await sfu.pull(
			pub.sessionId,
			changes.add.map((t) => ({ sessionId: t.sessionId, trackName: t.track }))
		);
		const offered: Pull[] = [];
		changes.add.forEach((wanted, i) => {
			const got = result.tracks[i];
			const from = state.pubs[wanted.speaker];
			if (got?.errorCode === 'empty_track_error' && from) markEmpty(from, wanted.track, Date.now());
			else if (got?.mid && !got.errorCode) delete from?.empty?.[wanted.track];
			if (got?.mid && !got.errorCode)
				offered.push({ speaker: wanted.speaker, track: wanted.track, mid: got.mid });
		});
		if (result.offer && offered.length) {
			state.pending[speaker] = offered;
			// Its answer brings it back here, to close the pictures these take the place of.
			if (changes.replaced.some((pull) => replacedBy(pull, offered))) state.dirty[speaker] = true;
			tell({ type: 'voice-offer', sdp: result.offer, tracks: offered });
		}
	}
}
