/**
 * How to write a whole trick-taking card game (plan M244), for the format guide: every object of
 * the file's `game`, drawn from the specs its reader checks (`data/ruleset/trick-parts.ts`).
 */
import starts from '#lib/core/data/ruleset/starts/trick.json' with { type: 'json' };
import { TRICK_PARTS } from '#lib/core/data/ruleset/trick-parts.ts';
import { partObjects, type GuideObject } from './guide-objects.ts';
import { exampleFile } from './table-example.ts';

export const TRICK_GUIDE_INTRO = [
	'Everyone plays a card in turn, following the suit led if they can, and one player takes the trick. Points are counted once the hands are empty. Nobody hosts it.',
	'Write your own as one JSON object with "kind": "game", the fields of The file, and a game with at least the five parts setup, deck, lead, points and end.',
	'Everyone plays for themselves, so there are no alignments or types. A card’s id is its suit’s id and its rank, as in “hearts-12”.',
	'twists are round cards: each round turns over another, and what it says of passing, playing or points comes before the game’s own. powers are dealt to players, each usable once a round.',
	'The app deals, holds players to the rules and keeps score, so the file has no setup sections, rules, characters, scripts or info tokens.'
];

/** Every object of a trick-taking game, outermost first, in the order a file is written. */
export const TRICK_GUIDE: GuideObject[] = partObjects(TRICK_PARTS);

/** A whole file to start from: what the Game designer starts one as. */
export const TRICK_EXAMPLE = exampleFile(starts.trick);
