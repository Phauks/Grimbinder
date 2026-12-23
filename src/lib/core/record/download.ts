/**
 * What goes in a recording's download (the owner's, after Game over): each line's voice, each
 * clip of a camera and the game's timeline, named so they sort by when they happened.
 */
import type { RecordingListing } from './recording.ts';

export interface DownloadPart {
	/** Where the server keeps it, after `/api/recordings/<id>`. */
	path: string;
	/** Its name in the zip, without the extension the file's type gives it. */
	name: string;
}

/** "hh-mm-ss" from the start: sorts in order, and every system takes it in a file name. */
export function fileTime(ms: number): string {
	const total = Math.max(0, Math.floor(ms / 1000));
	return [total / 3600, (total % 3600) / 60, total % 60]
		.map((n) => String(Math.floor(n)).padStart(2, '0'))
		.join('-');
}

/** A name as a file name: no folder marks or characters some systems refuse, kept short. */
export function safeName(name: string): string {
	const safe = name
		// eslint-disable-next-line no-control-regex -- control characters are what it removes
		.replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ')
		.replace(/\s+/g, ' ')
		.trim()
		.slice(0, 60);
	return safe || 'Someone';
}

/** Every file of the recording, in the zip's order. */
export function downloadParts(listing: RecordingListing): DownloadPart[] {
	const who = (speaker: string) => safeName(listing.names[speaker] ?? speaker);
	const width = String(Math.max(listing.lines.length, listing.clips.length)).length;
	const number = (index: number) => String(index + 1).padStart(width, '0');
	return [
		...listing.lines.map((line, index) => ({
			path: `/lines/${line.id}`,
			name: `voices/${number(index)} ${fileTime(line.startedAt - listing.startedAt)} ${who(line.speaker)}`
		})),
		...listing.clips.map((clip, index) => ({
			path: `/clips/${encodeURIComponent(clip.speaker)}/${clip.startedAt}`,
			name: `cameras/${number(index)} ${fileTime(clip.startedAt - listing.startedAt)} ${who(clip.speaker)}`
		})),
		...(listing.timeline ? [{ path: '/timeline', name: 'timeline' }] : [])
	];
}

/** The extension a file's type gives it in the zip. */
export function extensionFor(type: string): string {
	const base = type.split(';')[0].trim().toLowerCase();
	if (base.endsWith('/webm')) return 'webm';
	if (base.endsWith('/mp4')) return 'mp4';
	if (base === 'application/json') return 'json';
	return 'bin';
}
