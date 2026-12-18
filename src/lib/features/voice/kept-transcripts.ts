/**
 * Where this device keeps transcript lines after a game, when the Storyteller chose to keep
 * them (core/transcribe/kept-transcripts.ts). In this browser only; our server keeps none.
 * Until transcription moves into the game screens, the room's code stands for the game.
 */
import {
	forgetGame,
	keepLines,
	parseKeptTranscripts,
	type KeptGame
} from '#lib/core/transcribe/kept-transcripts.ts';
import type { TranscriptLine } from '#lib/core/transcribe/transcriber.ts';
import { readParsed, writeStored } from '#lib/ui/stored.ts';

const KEY = 'grim-games:kept-transcripts:v1';

const read = () => readParsed(KEY, parseKeptTranscripts);

/** The lines this device kept for `game`, if any. */
export function keptGame(game: string): KeptGame | undefined {
	return read().games[game];
}

/** Keeps `lines` for `game`, with the names they were said under. */
export function keepTranscript(
	game: string,
	lines: readonly TranscriptLine[],
	names: Readonly<Record<string, string>>
): void {
	if (!lines.length) return;
	writeStored(KEY, keepLines(read(), game, lines, names, Date.now()));
}

/** Forgets `game`'s lines on this device. */
export function forgetTranscript(game: string): void {
	const kept = read();
	const next = forgetGame(kept, game);
	if (next !== kept) writeStored(KEY, next);
}
