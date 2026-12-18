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
