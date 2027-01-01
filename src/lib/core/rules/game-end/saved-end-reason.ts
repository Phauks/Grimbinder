/**
 * How a game was won, as it is saved. Apart from working it out (`end-reason.ts`), so a screen that
 * only lists games doesn't load the rules.
 */
import type { CharacterId } from '#lib/core/data/types.ts';

/** `demon-dead` is the Demon's execution (saved under its first name, so old games still read). */
export type EndReason = 'demon-dead' | 'two-alive' | `character:${CharacterId}` | 'other';

/** The character an end reason names, if any. */
export function endReasonCharacter(reason: EndReason | undefined): CharacterId | undefined {
	return reason?.startsWith('character:') ? reason.slice('character:'.length) : undefined;
}

/** A reason other than the usual ends and the Storyteller's call. */
export const isAlternateEnd = (reason: EndReason | undefined): boolean =>
	endReasonCharacter(reason) !== undefined;

/** Reads a saved reason, dropping anything this build doesn't know. */
export function parseEndReason(value: unknown): EndReason | undefined {
	if (value === 'demon-dead' || value === 'two-alive' || value === 'other') return value;
	if (typeof value === 'string' && value.startsWith('character:') && value.length > 10) {
		return value as EndReason;
	}
	return undefined;
}
