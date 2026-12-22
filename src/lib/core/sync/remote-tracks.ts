/**
 * What a phone shows of the tracks arriving in a call. A face going big or small arrives as a
 * new track beside the old one (room-voice-pulls.ts CAMERA), so the old picture stays until the
 * new one arrives, rather than the face going missing in between.
 */
import type { MediaKind } from './room-voice.ts';

export interface RemoteTrack {
	mid: string;
	speaker: string;
	kind: MediaKind;
}

export interface RemoteTracks<T extends RemoteTrack> {
	/** Shown and heard now. */
	shown: readonly T[];
	/** Cameras arrived beside a shown one of the same speaker, not playing yet. */
	waiting: readonly T[];
	/** Shown cameras the room has closed, kept only until the one waiting plays. */
	closed: readonly string[];
}

export const NO_TRACKS: RemoteTracks<never> = { shown: [], waiting: [], closed: [] };

const sameFace = (a: RemoteTrack) => (b: RemoteTrack) =>
	a.kind === 'video' && b.kind === 'video' && a.speaker === b.speaker && a.mid !== b.mid;

/** `track` arrived; `playing` when its media already flows. */
export function arrived<T extends RemoteTrack>(
	tracks: RemoteTracks<T>,
	track: T,
	playing: boolean
): RemoteTracks<T> {
	const shown = tracks.shown.filter((t) => t.mid !== track.mid);
	const waiting = tracks.waiting.filter((t) => t.mid !== track.mid);
	const closed = tracks.closed.filter((mid) => mid !== track.mid);
	if (!playing && shown.some(sameFace(track)))
		return { shown, waiting: [...waiting, track], closed };
	return show({ shown, waiting, closed }, track);
}

/** The media of `mid` started: it takes the place of the picture it was waiting behind. */
export function playing<T extends RemoteTrack>(
	tracks: RemoteTracks<T>,
	mid: string
): RemoteTracks<T> {
	const track = tracks.waiting.find((t) => t.mid === mid);
	return track ? show(tracks, track) : tracks;
}

function show<T extends RemoteTrack>(tracks: RemoteTracks<T>, track: T): RemoteTracks<T> {
	const replaced = sameFace(track);
	const shown = [...tracks.shown.filter((t) => !replaced(t)), track];
	return {
		shown,
		waiting: tracks.waiting.filter((t) => t.mid !== track.mid),
		closed: tracks.closed.filter((mid) => shown.some((t) => t.mid === mid))
	};
}

/** The room closed `mids`: gone at once, but for a camera whose next picture is on its way. */
export function closedTracks<T extends RemoteTrack>(
	tracks: RemoteTracks<T>,
	mids: readonly string[]
): RemoteTracks<T> {
	const gone = new Set([...tracks.closed, ...mids]);
	const waiting = tracks.waiting.filter((t) => !gone.has(t.mid));
	const shown = tracks.shown.filter((t) => !gone.has(t.mid) || waiting.some(sameFace(t)));
	return { shown, waiting, closed: shown.filter((t) => gone.has(t.mid)).map((t) => t.mid) };
}
