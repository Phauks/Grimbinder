/**
 * The Transcript (Trevor, 2026-12-23: "We need a transcript tab as well"): the captioned lines
 * this device heard, as its own view lists them. By night and day, then by who spoke, the oldest
 * first. Only what this device played is ever in it (features/voice/captions writes it down), so
 * two people's transcripts of one game can differ.
 */
import type { GamePhase, PlayersPhase } from '../rules/game-phase.ts';

/** One line of someone's speech as text, by this device's clock (ms since 1970). */
export interface TranscriptLine {
	id: string;
	speaker: string;
	text: string;
	/** When they started and stopped saying it. */
	startedAt: number;
	endedAt: number;
	/** When it became text. */
	heardAt: number;
}

/** Where this device was from `at` on (its own clock): the night or day, and who could hear. */
export interface Moment {
	at: number;
	/** None before the game begins or after it ends, and in a game with no nights or days. */
	phase?: GamePhase;
	/** In a private talk, or a word with the Storyteller. */
	inPrivate: boolean;
}

/** A line as this device keeps it while its owner is in the room. */
export interface HeardLine {
	id: string;
	speaker: string;
	/** The speaker's name when they said it, for when they have left since. */
	name: string;
	text: string;
	/** When they started to say it, on this device's clock. */
	at: number;
	phase?: GamePhase;
	inPrivate: boolean;
}

/** One person's lines in a row, shown under one name and time. */
export type Run = readonly [HeardLine, ...HeardLine[]];

/** A night or a day, and what was said in it; no phase for lines said outside any. */
export interface TranscriptPart {
	phase?: GamePhase;
	count: number;
	runs: Run[];
}

/** The most lines kept: a long game with everyone captioned, and still little memory. */
export const MOST_LINES = 2000;
/** The most moments kept: a line comes seconds after it was said, never dozens of moves later. */
const MOST_MOMENTS = 30;
/** Someone who speaks again after this long gets their name and the time again. */
const RUN_GAP_MS = 2 * 60_000;

/** The night or day as the Transcript names it: Town is still that day. */
export function transcriptPhase(phase: PlayersPhase | undefined): GamePhase | undefined {
	if (!phase || phase.kind === 'setup') return phase;
	return { kind: phase.kind === 'night' ? 'night' : 'day', number: phase.number };
}

export function addMoment(moments: readonly Moment[], moment: Moment): Moment[] {
	return [...moments, moment].slice(-MOST_MOMENTS);
}

/**
 * `line` as it is kept: placed by when it was said, not when its text came, which is seconds
 * later and may be another day or out of a private talk.
 */
export function heardLine(
	line: TranscriptLine,
	name: string,
	moments: readonly Moment[]
): HeardLine {
	const at = line.startedAt;
	const then = moments.findLast((moment) => moment.at <= at) ?? moments[0];
	return {
		id: line.id,
		speaker: line.speaker,
		name,
		text: line.text,
		at,
		...(then?.phase && { phase: then.phase }),
		inPrivate: then?.inPrivate ?? false
	};
}

/** Adds `line` in the order things were said, as a short line's text can overtake a long one's. */
export function addLine(lines: readonly HeardLine[], line: HeardLine): HeardLine[] {
	const before = lines.findLastIndex((other) => other.at <= line.at) + 1;
	return lines.toSpliced(before, 0, line).slice(-MOST_LINES);
}

/** The lines whose words or speaker match `search`; `nameOf` gives a speaker's name now. */
export function searchLines(
	lines: readonly HeardLine[],
	search: string,
	nameOf: (line: HeardLine) => string
): readonly HeardLine[] {
	const words = search.trim().toLowerCase();
	if (!words) return lines;
	return lines.filter((line) => `${nameOf(line)}\n${line.text}`.toLowerCase().includes(words));
}

const samePhase = (a: GamePhase | undefined, b: GamePhase | undefined) =>
	JSON.stringify(a) === JSON.stringify(b);

/** `lines` by night and day, and in each by who spoke, where, without a long gap. */
export function transcriptParts(lines: readonly HeardLine[]): TranscriptPart[] {
	const parts: TranscriptPart[] = [];
	let last: HeardLine | undefined;
	for (const line of lines) {
		let part = parts.at(-1);
		// After the game there is no phase: what is said then goes on under the last one.
		if (!part || (line.phase && !samePhase(part.phase, line.phase))) {
			part = { ...(line.phase && { phase: line.phase }), count: 0, runs: [] };
			parts.push(part);
			last = undefined;
		}
		part.count++;
		const goesOn =
			last?.speaker === line.speaker &&
			last.inPrivate === line.inPrivate &&
			line.at - last.at < RUN_GAP_MS;
		const run = part.runs.at(-1);
		if (goesOn && run) part.runs[part.runs.length - 1] = [...run, line];
		else part.runs.push([line]);
		last = line;
	}
	return parts;
}
