import { NAME_COLOURS } from '#lib/core/profile/name-colour.ts';
import type { StorytellerEntry } from '#lib/core/sync/room-storytellers.ts';

/**
 * The colour a Storyteller has on every one of their devices, by the order they came in: pink,
 * sky, green, then orange, so none is the board's own gold.
 */
export const storytellerColour = (
	one: StorytellerEntry,
	list: readonly StorytellerEntry[]
): string => NAME_COLOURS[7 - 2 * Math.max(list.indexOf(one), 0)].colour;
