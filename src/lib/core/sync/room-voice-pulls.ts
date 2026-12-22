/**
 * Which tracks the room asks Cloudflare's Realtime SFU to send each phone (spike, see
 * room-voice.ts). Every phone has one SFU session: it publishes its own microphone and
 * camera there, and the room adds and closes the other people's tracks on it as people move,
 * night falls or the Storyteller calls someone. A phone never names what it receives.
 */
import { heardBy, type MediaKind, type VoiceMember, type VoiceState } from './room-voice.ts';

/**
 * Each camera sends two pictures (simulcast, developers.cloudflare.com/realtime/sfu/features/
 * simulcast/): `small` for every tile, and `large` only for the one face a phone spotlights
 * (Trevor, 2026-12-17: "I would like spotlight face available"). The names are the RIDs the
 * phone gives its encodings; `f` sorts before `q`, so the SFU's fallback order prefers large.
 */
export const LAYERS = { large: 'f', small: 'q' } as const;
export type Layer = (typeof LAYERS)[keyof typeof LAYERS];

/** Faces a phone can't see now, so gets no camera of: `all` while the app is in the background. */
export interface Unseen {
	all?: true;
	speakers?: string[];
}

function hidden(unseen: Unseen | undefined, speaker: string, spotlight?: string): boolean {
	if (!unseen) return false;
	if (unseen.all) return true;
	return speaker !== spotlight && (unseen.speakers?.includes(speaker) ?? false);
}

/** One track a phone publishes, by the name the SFU knows it by. */
export interface PublishedTrack {
	name: string;
	kind: MediaKind;
}

/** A speaker's SFU session and what it publishes. */
export interface Publication {
	sessionId: string;
	tracks: PublishedTrack[];
	/**
	 * The device said its connection to the SFU is up. Until then the SFU refuses to add
	 * tracks to its session ("Session is not ready yet", HTTP 425) and has none of its media
	 * to send anyone.
	 */
	connected?: true;
	/** Its camera is off: nobody is sent it, so faces show the picture instead. */
	cameraOff?: true;
	/**
	 * Its microphone is off and sends nothing. Who already receives it keeps it (no new offer on
	 * every mute), but nobody new asks for it until it is back on: the SFU holds a request for a
	 * track with no data for about 8 s before refusing it (measured Dec 18), and the room's other
	 * call messages wait behind that request.
	 */
	micOff?: true;
	/**
	 * Tracks the SFU refused as sending no data (`empty_track_error`), by name: not asked for
	 * again until `until`, or until the device turns that track back on.
	 */
	empty?: Record<string, Retry>;
}

/** Something to ask the SFU again: when, and how often it was refused. */
export interface Retry {
	until: number;
	tries: number;
}

/** How long a track the SFU called empty is first left alone; each refusal after doubles it. */
export const EMPTY_RETRY_MS = 20_000;
/** Refusals after which the room stops asking again on its own, and waits for any other change. */
export const EMPTY_TIMED_TRIES = 4;

/** Whether `track` of `publication` sends nothing now, as far as the room knows. */
export function sendsNothing(
	publication: Publication | undefined,
	track: string,
	now: number
): boolean {
	if (!publication) return false;
	const kind = publication.tracks.find((t) => t.name === track)?.kind;
	if (kind === 'audio' && publication.micOff) return true;
	const empty = publication.empty?.[track];
	return empty !== undefined && now < empty.until;
}

/** Notes that the SFU refused `track` as empty at `now`, leaving it alone twice as long as before. */
export function markEmpty(publication: Publication, track: string, now: number): void {
	const tries = (publication.empty?.[track]?.tries ?? 0) + 1;
	const until = now + EMPTY_RETRY_MS * 2 ** (tries - 1);
	publication.empty = { ...publication.empty, [track]: { until, tries } };
}

/**
 * When the room should next ask again for a track the SFU called empty on its own, if any
 * still has timed tries left. Without one, the next join, switch or move asks again.
 */
export function nextEmptyRetry(
	publications: Readonly<Record<string, Publication>>,
	now: number
): number | undefined {
	return soonest(
		Object.values(publications).flatMap((p) => Object.values(p.empty ?? {})),
		EMPTY_TIMED_TRIES,
		now
	);
}

/**
 * The first of `retries` still to come. One already due was looked at by the sync that just
 * ran: if it is still there, nobody wants it now, and a timer for it would never stop.
 */
function soonest(retries: Retry[], timedTries: number, now: number): number | undefined {
	const times = retries.filter((r) => r.tries <= timedTries && r.until > now).map((r) => r.until);
	return times.length ? Math.min(...times) : undefined;
}

/** How long before the SFU is asked again to stop a track; each failure after doubles it. */
export const UNCLOSED_RETRY_MS = 5_000;
/** Failures after which the room stops asking on its own; every other change still asks. */
export const UNCLOSED_TIMED_TRIES = 5;

/** The SFU didn't stop everything a device may no longer receive at `now`: when to ask again. */
export function unclosedAgain(before: Retry | undefined, now: number): Retry {
	const tries = (before?.tries ?? 0) + 1;
	return { until: now + UNCLOSED_RETRY_MS * 2 ** (tries - 1), tries };
}

/** When the room should next ask again on its own to stop what is still being sent. */
export function nextUnclosedRetry(
	unclosed: Readonly<Record<string, Retry>>,
	now: number
): number | undefined {
	return soonest(Object.values(unclosed), UNCLOSED_TIMED_TRIES, now);
}

/**
 * `changes` without new requests for tracks that send nothing: the SFU would hold each for
 * seconds and then refuse it. Tracks already received stay, and closes and picture swaps go on.
 */
export function onlySending(
	changes: PullChanges,
	publications: Readonly<Record<string, Publication>>,
	now: number
): PullChanges {
	return {
		...changes,
		add: changes.add.filter((want) => !sendsNothing(publications[want.speaker], want.track, now))
	};
}

/** A track a phone receives: whose, which, and where it arrives on its connection (`mid`). */
export interface Pull {
	speaker: string;
	track: string;
	mid: string;
	/** Which picture of a camera arrives; absent for audio. */
	layer?: Layer;
}

/** A track a phone should receive and doesn't yet. */
export interface WantedTrack {
	speaker: string;
	track: string;
	sessionId: string;
	/** Which picture of a camera to send; absent for audio. */
	layer?: Layer;
}

/**
 * Every track `listener` should receive now, speakers in `publications`' order. Cameras come
 * small, except the large picture of `spotlight`, the one face `listener` shows big. No camera
 * comes that `listener` can't see now (`unseen`, Trevor 2026-12-18: "I wanna reduce that"):
 * faces scrolled out of view, or every face while the app is in the background; their voices
 * still come.
 */
export function wantedTracks(
	voice: VoiceState,
	members: readonly VoiceMember[],
	publications: Readonly<Record<string, Publication>>,
	listener: string,
	spotlight?: string,
	unseen?: Unseen
): WantedTrack[] {
	const speakers = Object.keys(publications);
	const wanted: WantedTrack[] = [];
	for (const kind of ['audio', 'video'] as const) {
		const heard = new Set(heardBy(voice, members, listener, speakers, kind));
		for (const speaker of speakers) {
			const publication = publications[speaker];
			if (!heard.has(speaker) || !publication.connected) continue;
			for (const track of publication.tracks) {
				if (track.kind !== kind) continue;
				if (kind === 'video' && (publication.cameraOff || hidden(unseen, speaker, spotlight)))
					continue;
				const want: WantedTrack = { speaker, track: track.name, sessionId: publication.sessionId };
				if (kind === 'video') want.layer = speaker === spotlight ? LAYERS.large : LAYERS.small;
				wanted.push(want);
			}
		}
	}
	return wanted;
}

/**
 * Whether the room may add tracks to a device's session now: once its connection is up, or
 * before it has any connection at all (a listen-only device, whose first tracks open it).
 */
export function canReceive(publication: Publication, pulls: readonly Pull[]): boolean {
	return publication.connected === true || (!publication.tracks.length && !pulls.length);
}

/** What to change on a phone's session: tracks to add, pulls to close, pictures to swap. */
export interface PullChanges {
	add: WantedTrack[];
	close: Pull[];
	/** Pulls kept, but now wanted in another picture size. */
	relayer: { pull: Pull; layer: Layer }[];
}

const keyOf = (pull: { speaker: string; track: string }) => `${pull.speaker}\u0000${pull.track}`;

/** The changes that take `have` to `want`. */
export function pullChanges(have: readonly Pull[], want: readonly WantedTrack[]): PullChanges {
	const wanted = new Map(want.map((track) => [keyOf(track), track]));
	const had = new Set(have.map(keyOf));
	const relayer: PullChanges['relayer'] = [];
	for (const pull of have) {
		const layer = wanted.get(keyOf(pull))?.layer;
		if (layer && pull.layer && layer !== pull.layer) relayer.push({ pull, layer });
	}
	return {
		add: want.filter((track) => !had.has(keyOf(track))),
		close: have.filter((pull) => !wanted.has(keyOf(pull))),
		relayer
	};
}

/** Nothing to change. */
export function noChanges(changes: PullChanges): boolean {
	return changes.add.length === 0 && changes.close.length === 0 && changes.relayer.length === 0;
}
