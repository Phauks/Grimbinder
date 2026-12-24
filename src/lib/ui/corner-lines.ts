/**
 * Which of the game's info lines (core/sync/corner-lines.ts) this device shows on the board, and
 * in the corner of its players' grims: Theme > Board's choices, kept with the preferences.
 */
import { CORNER_LINES, type CornerLine } from '#lib/core/sync/corner-lines.ts';

export type CornerLines = Record<CornerLine, boolean>;

/** The corner as it starts: everything but the version and the players. */
export const DEFAULT_CORNER_LINES: CornerLines = Object.fromEntries(
	CORNER_LINES.map((line) => [line, line !== 'version' && line !== 'players'])
) as CornerLines;

const flag = (value: unknown) => (typeof value === 'boolean' ? value : undefined);

/** The saved choices, with any missing taking their default. */
export function parseCornerLines(raw: unknown): CornerLines {
	const input = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
	const out: CornerLines = { ...DEFAULT_CORNER_LINES };
	for (const line of CORNER_LINES) {
		const value = flag(input[line]);
		if (value !== undefined) out[line] = value;
	}
	return out;
}
