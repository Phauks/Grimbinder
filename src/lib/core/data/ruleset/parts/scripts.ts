/**
 * A script for the game. `counts`: how many characters of each type one usually has, by type id,
 * a guide shown beside the Script builder's counts, never a limit (Trevor, 2026-10-18). A game
 * mode can set its
 * own (Teensyville's smaller scripts). A game that leaves it out has no usual counts, so the
 * builder shows none (Trevor, 2026-12-18: the builder's details follow the chosen game).
 */
import { about, byKey, NUM, obj, type SpecValue } from '#lib/core/data/field-spec.ts';
import { gamePart } from './part.ts';

const SPEC = about(
	'A script for the game.',
	obj({
		counts: about(
			'For each character type, how many a script usually has: a guide, never a limit.',
			byKey(NUM)
		)
	})
);

/** A game that leaves it out: no usual counts. */
export const NO_SCRIPT_COUNTS: SpecValue<typeof SPEC> = { counts: {} };

export const SCRIPTS = gamePart(SPEC, NO_SCRIPT_COUNTS);
