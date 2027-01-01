/**
 * Which tracks the room asks Cloudflare's Realtime SFU to send each phone (spike, see
 * room-voice.ts). Every phone has one SFU session: it publishes its own microphone and
 * camera there, and the room adds and closes the other people's tracks on it as people move,
 * night falls or the Storyteller calls someone. A phone never names what it receives.
 */
import type { Lines } from './call-upload.ts';
import { screenOf } from './room-screens.ts';
import { heardBy, type MediaKind, type VoiceMember, type VoiceState } from './room-voice.ts';

/**
 * Each camera sends two pictures, as two tracks by these names: `small` for every tile, and
 * `large` only for the one face a phone spotlights (Trevor, 2026-12-17: "I would like spotlight
 * face available"). Two tracks rather than one simulcast track, because VP9 simulcast isn't
 * there in Firefox (bugzilla.mozilla.org/show_bug.cgi?id=1633876) nor yet in released Safari.
 */
export const CAMERA = { small: 'cam', large: 'cam-large' } as const;

/**
 * A place in every device's offer that never sends. The SFU takes no offer without a track, so
 * this is the one it is told of on joining, and the others as they start (`startedTracks`).
 */
export const SPARE = 'spare';

/** The name of the track a shared screen goes out as (room-screens.ts). */
export const SCREEN = 'screen';

export const isCamera = (track: string) => track === CAMERA.small || track === CAMERA.large;

/** The one picture of a camera to send: the large one when `big`, or whichever there is. */
function onePicture(tracks: PublishedTrack[], big: boolean): PublishedTrack[] {
	const name = big ? CAMERA.large : CAMERA.small;
	const picture = tracks.find((track) => track.name === name) ?? tracks[0];
	return picture ? [picture] : [];
}

/**
 * Faces a phone can't see now, so gets no camera of: `all` while the app is in the background,
 * `but` the one its small call window shows over the other tabs.
 */
export interface Unseen {
	all?: true;
	but?: string;
	speakers?: string[];
	/** Its connection is too slow for anyone's face; the shared screen still comes. */
	faces?: true;
	/** It shows the board instead of the shared screen, so gets no picture of that either. */
	screen?: true;
}

function hidden(unseen: Unseen | undefined, speaker: string, spotlight?: string): boolean {
	if (!unseen) return false;
	if (unseen.faces) return true;
	if (unseen.all) return speaker !== unseen.but;
	return speaker !== spotlight && (unseen.speakers?.includes(speaker) ?? false);
}

/** One track a phone publishes, by the name the SFU knows it by. */
export interface PublishedTrack {
	name: string;
	kind: MediaKind;
	/** Where it is on its device's connection. */
	mid?: string;
	/**
	 * It sends nothing yet, or hasn't been told to the SFU yet. That waits until it sends: the SFU forgets a track that has sent
	 * nothing for 30 s (developers.cloudflare.com/realtime/sfu/platform/limits/) and then drops
	 * what it sends later. One told of once it sends reaches everyone, however late that is, and one
	 * that has sent once is kept while it is off (both measured on Cloudflare, 2026-12-23).
	 */
	idle?: true;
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
	/** Its large picture was asked for (`voice-large`), and it is `sending` it: only then is it sent on. */
	large?: { lines: Lines; sending?: true };
	/** Its connection is too slow (`voice-slow`), so only its small picture is asked of it. */
	slow?: true;
	/** It sends its screen now. */
	screenOn?: true;
	/**
	 * A stream's page, which hides its address from the computer that carries the call: what it
	 * receives goes through Cloudflare's relay and counts as data of ours (call-host.ts).
	 */
	hidden?: true;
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
	const published = publication.tracks.find((t) => t.name === track);
	if (published?.idle || (published?.kind === 'audio' && publication.micOff)) return true;
	if (track === CAMERA.large && !publication.large?.sending) return true;
	if (track === SCREEN && !publication.screenOn) return true;
	const empty = publication.empty?.[track];
	return empty !== undefined && now < empty.until;
}

/** The idle tracks of `publication` that send now, so the SFU can be told of them. */
export function startedTracks(publication: Publication): PublishedTrack[] {
	return publication.tracks.filter(({ name, kind, idle }) => {
		if (!idle) return false;
		if (name === CAMERA.large) return publication.large?.sending === true;
		if (name === SCREEN) return publication.screenOn === true;
		return !(kind === 'audio' ? publication.micOff : publication.cameraOff);
	});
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
 * seconds and then refuse it. Tracks already received stay, and closes go on.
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
}

/** A track a phone should receive and doesn't yet. */
export interface WantedTrack {
	speaker: string;
	track: string;
	sessionId: string;
}

/**
 * Every track `listener` should receive now, speakers in `publications`' order. Cameras come
 * small, except the large picture of `spotlight`, the one face `listener` shows big. No camera
 * comes that `listener` can't see now (`unseen`, Trevor 2026-12-18: "I wanna reduce that"):
 * faces scrolled out of view, or every face while the app is in the background; their voices
 * still come. Last, the shared screen, unless `listener` shows the board instead.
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
			let tracks = publication.tracks.filter(({ name, kind: k }) => k === kind && name !== SCREEN);
			if (kind === 'video') {
				if (publication.cameraOff || hidden(unseen, speaker, spotlight)) continue;
				// The small window never needs the large picture, and a slow connection can't send it.
				const large = speaker === spotlight && !unseen?.all && !publication.slow;
				tracks = onePicture(tracks, large);
			}
			for (const track of tracks)
				wanted.push({ speaker, track: track.name, sessionId: publication.sessionId });
		}
	}
	const sharer = screenOf(voice, members, listener);
	const from = sharer && sharer !== listener ? publications[sharer] : undefined;
	if (sharer && from?.connected && from.screenOn && !unseen?.all && !unseen?.screen)
		wanted.push({ speaker: sharer, track: SCREEN, sessionId: from.sessionId });
	return wanted;
}

/**
 * Whether the room may add tracks to a device's session now: once its connection is up, or
 * before it has any connection at all (a listen-only device, whose first tracks open it).
 */
export function canReceive(publication: Publication, pulls: readonly Pull[]): boolean {
	return publication.connected === true || (!publication.tracks.length && !pulls.length);
}

/** What to change on a phone's session: tracks to add and pulls to close. */
export interface PullChanges {
	add: WantedTrack[];
	close: Pull[];
	/**
	 * Pictures of a camera that `add` has in the other size: closed only by the next sync, once
	 * the new one is there, so the face never goes missing in between.
	 */
	replaced: Pull[];
}

const keyOf = (pull: { speaker: string; track: string }) => `${pull.speaker}\u0000${pull.track}`;

/** Whose large picture `tracks` have: everything devices receive, or should. */
export function shownBig(tracks: readonly { speaker: string; track: string }[]): Set<string> {
	const big = tracks.filter((track) => track.track === CAMERA.large);
	return new Set(big.map((track) => track.speaker));
}

/** The changes that take `have` to `want`. */
export function pullChanges(have: readonly Pull[], want: readonly WantedTrack[]): PullChanges {
	const wanted = new Set(want.map(keyOf));
	const had = new Set(have.map(keyOf));
	const add = want.filter((track) => !had.has(keyOf(track)));
	const gone = have.filter((pull) => !wanted.has(keyOf(pull)));
	const replaced = gone.filter((pull) => replacedBy(pull, add));
	return { add, close: gone.filter((pull) => !replaced.includes(pull)), replaced };
}

/** Whether `tracks` has the same camera as `pull`, in its other size. */
export function replacedBy(pull: Pull, tracks: readonly { speaker: string; track: string }[]) {
	return (
		isCamera(pull.track) &&
		tracks.some((track) => track.speaker === pull.speaker && isCamera(track.track))
	);
}

/** Nothing to change now. */
export function noChanges(changes: PullChanges): boolean {
	return changes.add.length === 0 && changes.close.length === 0;
}
