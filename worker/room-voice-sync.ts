/**
 * Brings what the SFU sends each device in the call in line with what the room says it may
 * receive (room-voice.ts runs it, one step at a time per room).
 */
import type { VoiceMember, VoiceState } from '../src/lib/core/sync/room-voice.ts';
import { allowedTracks, type VoiceModeration } from '../src/lib/core/sync/room-voice-moderation.ts';
import type {
	VoiceClientMessage,
	VoiceServerMessage
} from '../src/lib/core/sync/room-voice-protocol.ts';
import type { CallLocks } from '../src/lib/core/sync/call-locks.ts';
import type { Lines } from '../src/lib/core/sync/call-upload.ts';
import {
	CAMERA,
	canReceive,
	markEmpty,
	nextEmptyRetry,
	nextUnclosedRetry,
	noChanges,
	onlySending,
	pullChanges,
	replacedBy,
	shownBig,
	startedTracks,
	unclosedAgain,
	wantedTracks,
	type Publication,
	type Pull,
	type Retry,
	type Unseen,
	type WantedTrack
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
	/** The Storyteller's program that holds these sessions (call-host.ts); none on our servers. */
	onHost?: string;
	/** Who can open whose voice and camera there (room-voice-locks.ts). */
	locks?: CallLocks;
}

/** Who is synced, and what decides what they may receive. */
export interface SyncFor {
	speaker: string;
	voice: VoiceState;
	roster: VoiceMember[];
	/** The Storyteller's moderation (room-voice-moderation.ts), on top of who would hear whom. */
	mod: VoiceModeration | undefined;
	level: BudgetLevel;
	/** Of what they would receive, only this: what a page may stream (room-stream.ts). */
	only?: (track: WantedTrack) => boolean;
}

/**
 * What this month's data allows `speaker`: all of it where someone's own computer sends
 * them the call, unless they are a stream's page, as then it comes through Cloudflare's relay.
 */
export const levelFor = (state: SfuState, speaker: string, month: BudgetLevel): BudgetLevel =>
	state.onHost && !state.pubs[speaker]?.hidden ? 'ok' : month;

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
export async function stopSending(
	sfu: Sfu,
	sessionId: string,
	mids: string[]
): Promise<CloseResult> {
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

/** A stream on for the first time in this session: others can be sent it from here on. */
export async function syncStarted(sfu: Sfu, pub: Publication): Promise<void> {
	const started = pub.connected ? startedTracks(pub) : [];
	if (!started.length) return;
	await sfu.start(
		pub.sessionId,
		started.map(({ mid = '', name }) => ({ mid, trackName: name }))
	);
	for (const track of started) delete track.idle;
}

/**
 * Asks for the large picture of exactly those whose face someone shows big (`big`), of at most
 * `lines` (largestPicture in room-pro.ts): a phone nobody enlarges is spared the work of making it (Trevor,
 * 2026-12-23: "Only when enlarged").
 */
export function syncLarge(
	state: SfuState,
	big: ReadonlySet<string>,
	lines: Lines,
	tell: (speaker: string, message: VoiceServerMessage) => void
): void {
	for (const [speaker, pub] of Object.entries(state.pubs)) {
		if (big.has(speaker)) {
			if (pub.large?.lines === lines) continue;
			pub.large = { ...pub.large, lines };
			tell(speaker, { type: 'voice-large', on: true, lines });
		} else if (pub.large) {
			delete pub.large;
			tell(speaker, { type: 'voice-large', on: false });
		}
	}
}

/** `pub`'s device sends its large picture now; whether that changes what others can be sent. */
export function largeStarted(pub: Publication): boolean {
	if (!pub.large || pub.large.sending) return false;
	pub.large.sending = true;
	delete pub.empty?.[CAMERA.large];
	return true;
}

/** What a device says it can't see now, which it isn't sent until it can. */
export function noteUnseen(
	state: SfuState,
	speaker: string,
	{ all, but, speakers, faces, screen }: Extract<VoiceClientMessage, { type: 'voice-unseen' }>
): void {
	const unseen = { ...state.unseen };
	if (all) unseen[speaker] = { all, ...(but && { but }) };
	else if (speakers?.length || faces || screen)
		unseen[speaker] = {
			speakers: speakers ?? [],
			...(faces && { faces }),
			...(screen && { screen })
		};
	else delete unseen[speaker];
	state.unseen = unseen;
}

/** Whose face someone shows big: those a device should get the large picture of, or still does. */
export function facesShownBig(state: SfuState, rules: Omit<SyncFor, 'speaker'>): Set<string> {
	const wanted = Object.keys(state.pubs).flatMap((speaker) =>
		wantedBy(state, { ...rules, speaker })
	);
	const sent = [...Object.values(state.pulls), ...Object.values(state.pending)].flat();
	return shownBig([...wanted, ...sent]);
}

/** Every track `speaker`'s device should receive now. */
function wantedBy(
	state: SfuState,
	{ speaker, voice, roster, mod, level, only = () => true }: SyncFor
): WantedTrack[] {
	const wanted = wantedTracks(
		voice,
		roster,
		state.pubs,
		speaker,
		state.spotlight?.[speaker],
		state.unseen?.[speaker]
	);
	return allowedTracks(
		mod,
		state.pubs,
		speaker,
		affordable(wanted, state, levelFor(state, speaker, level))
	).filter(only);
}

/**
 * Adds `tracks` to what `pub`'s device receives. One that only listens has no connection until
 * its first track, and the SFU ends a session nobody connects to (410, seen on Cloudflare
 * 2026-12-23 after 33 s of everyone being muted): it gets a new one then, which it can't tell.
 */
async function pullFor(
	sfu: Sfu,
	pub: Publication,
	tracks: { sessionId: string; trackName: string }[]
): ReturnType<Sfu['pull']> {
	try {
		return await sfu.pull(pub.sessionId, tracks);
	} catch (error) {
		const ended = error instanceof SfuError && error.status === 410;
		if (!ended || pub.connected || pub.tracks.length) throw error;
		pub.sessionId = await sfu.newSession();
		return sfu.pull(pub.sessionId, tracks);
	}
}

/**
 * Brings one device's received tracks up to date: closes what it may no longer receive at
 * once, and offers what it now may. Skipped (and marked) while it owes an answer. A track the
 * SFU didn't stop stays on the device's list, so every sync asks again until it has.
 */
export async function syncOne(
	sfu: Sfu,
	state: SfuState,
	who: SyncFor,
	tell: (message: VoiceServerMessage) => void
): Promise<void> {
	const { speaker } = who;
	const pub = state.pubs[speaker];
	if (!pub) return;
	if (state.pending[speaker]) {
		state.dirty[speaker] = true;
		return;
	}
	const have = state.pulls[speaker] ?? [];
	// Its `voice-connected` brings it back here once its connection is up.
	if (!canReceive(pub, have)) return;
	const changes = onlySending(pullChanges(have, wantedBy(state, who)), state.pubs, Date.now());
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
		const result = await pullFor(
			sfu,
			pub,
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

/**
 * A device turned its camera or microphone on or off: whether that changed anything. Back on,
 * its tracks of that kind may be asked for again at once.
 */
export function switchTrack(
	pub: Publication,
	type: 'voice-camera' | 'voice-mic',
	on: boolean
): boolean {
	const flag = type === 'voice-camera' ? 'cameraOff' : 'micOff';
	if (!pub[flag] === on) return false;
	if (on) {
		delete pub[flag];
		const kind = type === 'voice-camera' ? 'video' : 'audio';
		for (const track of pub.tracks) if (track.kind === kind) delete pub.empty?.[track.name];
	} else pub[flag] = true;
	return true;
}
