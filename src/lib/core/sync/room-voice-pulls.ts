/**
 * Which tracks the room asks Cloudflare's Realtime SFU to send each phone (spike, see
 * room-voice.ts). Every phone has one SFU session: it publishes its own microphone and
 * camera there, and the room adds and closes the other people's tracks on it as people move,
 * night falls or the Storyteller calls someone. A phone never names what it receives.
 */
import { heardBy, type MediaKind, type VoiceMember, type VoiceState } from './room-voice.ts';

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

/** Every track `listener` should receive now, speakers in `publications`' order. */
export function wantedTracks(
	voice: VoiceState,
	members: readonly VoiceMember[],
	publications: Readonly<Record<string, Publication>>,
	listener: string
): WantedTrack[] {
	const speakers = Object.keys(publications);
	const wanted: WantedTrack[] = [];
	for (const kind of ['audio', 'video'] as const) {
		const heard = new Set(heardBy(voice, members, listener, speakers, kind));
		for (const speaker of speakers) {
			const publication = publications[speaker];
			if (!heard.has(speaker) || !publication.connected) continue;
			for (const track of publication.tracks) {
				if (track.kind === kind) {
					wanted.push({ speaker, track: track.name, sessionId: publication.sessionId });
				}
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

/** What to change on a phone's session: tracks to add, and pulls to close. */
export interface PullChanges {
	add: WantedTrack[];
	close: Pull[];
}

const keyOf = (pull: { speaker: string; track: string }) => `${pull.speaker}\u0000${pull.track}`;

/** The changes that take `have` to `want`. */
export function pullChanges(have: readonly Pull[], want: readonly WantedTrack[]): PullChanges {
	const wanted = new Set(want.map(keyOf));
	const had = new Set(have.map(keyOf));
	return {
		add: want.filter((track) => !had.has(keyOf(track))),
		close: have.filter((pull) => !wanted.has(keyOf(pull)))
	};
}

/** Nothing to change. */
export function noChanges(changes: PullChanges): boolean {
	return changes.add.length === 0 && changes.close.length === 0;
}
