/**
 * Each person's own camera, recorded by their own device while they talk (Pro recording,
 * Trevor 2026-12-22: "recording and saving videos and audio should be pro"). The server records
 * voices; a camera can't be recorded there in full size, so the device films itself in clips,
 * one per stretch of talk, and sends each when it ends. Only someone who turned Record my camera
 * on is filmed, only while recording is on (record-rules.ts recordedCameras).
 */
import { isStoryteller, TOWN, type VoiceView } from '../sync/room-voice.ts';

/** A clip's bit rate, the call's large picture's (call-pictures.ts): about 112 MB an hour of talk. */
export const CLIP_BITS_PER_SECOND = 250_000;
/** A clip ends this long after its owner stops talking, so a pause between words isn't a cut. */
export const CLIP_QUIET_MS = 2_000;
/** The longest clip; a longer stretch of talk carries on in the next one. */
export const CLIP_MAX_MS = 60_000;
/** The largest clip the server takes: a minute at the bit rate, with room to spare. */
export const CLIP_MAX_BYTES = 4 * 1024 * 1024;
/** The most clips of one person a recording keeps: ten hours of talk at a minute each. */
export const CLIPS_PER_PERSON = 600;
/** How late a clip may arrive after it ended, for a device that lost its connection a while. */
export const CLIP_LATE_MS = 15 * 60 * 1000;
/** The kinds of file a clip may be: WebM, or MP4 where a browser films nothing else (iOS before 18.4). */
export const CLIP_TYPES = ['video/webm', 'video/mp4'] as const;
export type ClipType = (typeof CLIP_TYPES)[number];

/**
 * Whether a camera may be filmed where its owner is now: in Town by day, outside any private
 * talk or talk with the Storyteller. A clip is kept for everyone at the table, so one filmed
 * in a room, a private talk or at night would tell them who talked there, and when.
 */
export function inTheOpen(view: VoiceView | undefined, you: string | undefined): boolean {
	if (!view || view.phase !== 'day' || view.here !== TOWN || view.called) return false;
	return !isStoryteller(you) || !view.call?.length;
}

/** What the device knows each moment it decides whether to film. */
export interface CameraMoment {
	/** The room records this person's camera now (VoiceRecording.cameras holds them). */
	recorded: boolean;
	/** They are in the open (`inTheOpen`). */
	open: boolean;
	/** Their camera is on and sending. */
	cameraOn: boolean;
	/** Their microphone is on: talking with it muted isn't talking to the table, so isn't filmed. */
	micOn: boolean;
	/** When they last talked; undefined when not since the call started. */
	talkedAt: number | undefined;
	now: number;
	/** When the clip being filmed started, if one is. */
	filmingSince: number | undefined;
}

/**
 * What to do now: start a clip, end the one being filmed and send it (`stop`), end it and
 * throw it away (`drop`), or carry on as it is. A clip is thrown away on the device when its
 * owner takes their yes back, recording stops, the camera goes off or they leave the open:
 * nothing filmed then is sent.
 */
export type CameraStep = 'start' | 'stop' | 'drop' | 'stay';

export function cameraStep(moment: CameraMoment): CameraStep {
	const { recorded, open, cameraOn, micOn, talkedAt, now, filmingSince } = moment;
	const talking = micOn && talkedAt !== undefined && now - talkedAt < CLIP_QUIET_MS;
	const allowed = recorded && open && cameraOn;
	if (filmingSince === undefined) return allowed && talking ? 'start' : 'stay';
	if (!allowed) return 'drop';
	if (!talking || now - filmingSince >= CLIP_MAX_MS) return 'stop';
	return 'stay';
}

/** The header a clip's end time travels in; its start is in the address. */
export const CLIP_ENDED_HEADER = 'X-Clip-Ended';

/** Where every clip of `speaker`'s camera in a recording is filed. */
export const clipsPrefix = (id: string, speaker: string) =>
	`rec/${id}/cameras/${encodeURIComponent(speaker)}/`;

/** A clip's file name in the recording: whose camera, and when it started. */
export const clipKey = (id: string, speaker: string, startedAt: number) =>
	`${clipsPrefix(id, speaker)}${startedAt}`;

/** Who the room records the camera of now (`cameras.json`), for the upload route to check. */
export const camerasKey = (id: string) => `rec/${id}/cameras.json`;

/** The clip's facts as object metadata (strings only). */
export function clipMetadata(clip: {
	speaker: string;
	startedAt: number;
	endedAt: number;
}): Record<string, string> {
	return {
		speaker: clip.speaker,
		startedAt: String(clip.startedAt),
		endedAt: String(clip.endedAt)
	};
}

/** Reads a clip back from its object's metadata; none when anything is off. */
export function clipFromMetadata(meta: Record<string, string> | undefined) {
	if (!meta?.speaker) return undefined;
	const startedAt = Number(meta.startedAt);
	const endedAt = Number(meta.endedAt);
	if (!Number.isSafeInteger(startedAt) || !Number.isSafeInteger(endedAt)) return undefined;
	return { speaker: meta.speaker, startedAt, endedAt };
}

/** The clip type a content type names, or none for anything else (codecs after `;` allowed). */
export function clipType(contentType: string | null): ClipType | undefined {
	const base = contentType?.split(';')[0]?.trim().toLowerCase();
	return CLIP_TYPES.find((type) => type === base);
}

/**
 * Whether a clip said to run from `startedAt` to `endedAt` can be taken at `now`: in order, no
 * longer than a clip may be (with a second's slack), not before `from` (the recording's start,
 * or its owner's last Delete), not from the future, and not long after it ended.
 */
export function clipTimesFit(
	startedAt: number,
	endedAt: number,
	now: number,
	from: number
): boolean {
	return (
		Number.isSafeInteger(startedAt) &&
		Number.isSafeInteger(endedAt) &&
		startedAt >= from &&
		startedAt <= endedAt &&
		endedAt - startedAt <= CLIP_MAX_MS + 1_000 &&
		endedAt <= now + 60_000 &&
		endedAt >= now - CLIP_LATE_MS
	);
}

/** When `speaker` last deleted what was recorded of them; clips begun before it are refused. */
export const deletedKey = (id: string, speaker: string) =>
	`rec/${id}/deleted/${encodeURIComponent(speaker)}`;
